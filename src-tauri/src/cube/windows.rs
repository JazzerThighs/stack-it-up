use super::*;
use ::windows::{
    core::{Result as WinResult, GUID},
    Devices::Bluetooth::{
        Advertisement::*, BluetoothConnectionStatus, BluetoothLEDevice, GenericAttributeProfile::*,
    },
    Foundation::TypedEventHandler,
    Storage::Streams::{DataReader, DataWriter},
};
use serde_json::json;
use std::{
    sync::{mpsc, Arc, Mutex},
    time::{Duration, Instant},
};

// Android packages this same allowlist as an asset. A scan can only select
// an index. Service and characteristic identifiers never come from the UI.
#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct Profile {
    prefixes: Vec<String>,
    service: String,
    state: String,
    command: Option<String>,
    motion: Option<String>,
    #[serde(default)]
    verify_by_turn: bool,
    writes: Vec<usize>,
    #[serde(default)]
    single: Vec<u8>,
    #[serde(default)]
    address: bool,
    #[serde(default)]
    require_name: bool,
}

fn profiles() -> &'static [Profile] {
    static PROFILES: std::sync::OnceLock<Vec<Profile>> = std::sync::OnceLock::new();
    PROFILES.get_or_init(|| {
        serde_json::from_str(include_str!("../../cube-profiles/smartcubes.json"))
            .expect("smartcube profiles")
    })
}
impl Profile {
    fn named(&self, name: &str) -> bool {
        self.prefixes.iter().any(|prefix| {
            name.get(..prefix.len())
                .is_some_and(|s| s.eq_ignore_ascii_case(prefix))
        })
    }
    fn matches(&self, uuid: GUID, name: &str) -> bool {
        GUID::try_from(self.service.as_str()).ok() == Some(uuid)
            && (!self.require_name || self.named(name))
    }
    fn accepts(&self, bytes: &[u8]) -> bool {
        self.writes.contains(&bytes.len()) || matches!(bytes, [byte] if self.single.contains(byte))
    }
    fn valid_packet(&self, motion: bool, bytes: &[u8]) -> bool {
        if motion {
            return self.motion.is_some() && bytes.len() == 20;
        }
        if self.verify_by_turn {
            // Count followed by six bytes per increment. Devices may pad a frame.
            return bytes.first().is_some_and(|&count| {
                count > 0 && 1 + usize::from(count) * 6 <= bytes.len() && bytes.len() <= 512
            });
        }
        if self.command.is_none() {
            return bytes.len() == 20;
        }
        let min = if self.single.is_empty() { 16 } else { 5 };
        (min..=512).contains(&bytes.len())
    }
}
const GONE: &str = "Cube selection expired.";
type Events = Channel<Value>;

struct Scan {
    watcher: BluetoothLEAdvertisementWatcher,
    token: i64,
    addresses: Arc<Mutex<Vec<(u64, String)>>>,
}
impl Drop for Scan {
    fn drop(&mut self) {
        let _ = self.watcher.RemoveReceived(self.token);
        let _ = self.watcher.Stop();
    }
}
impl Scan {
    fn start(all: bool, events: Events) -> WinResult<Self> {
        let watcher = BluetoothLEAdvertisementWatcher::new()?;
        watcher.SetScanningMode(BluetoothLEScanningMode::Active)?;
        let addresses = Arc::new(Mutex::new(Vec::<(u64, String)>::new()));
        let seen = addresses.clone();
        let token = watcher.Received(&TypedEventHandler::<
            BluetoothLEAdvertisementWatcher,
            BluetoothLEAdvertisementReceivedEventArgs,
        >::new(move |_, args| {
            let Some(args) = args.as_ref() else {
                return Ok(());
            };
            let ad = args.Advertisement()?;
            let name: String = ad.LocalName()?.to_string().chars().take(48).collect();
            if !all && !profiles().iter().any(|p| p.named(&name)) {
                let ids = ad.ServiceUuids()?;
                if !(0..ids.Size()?).any(|i| {
                    ids.GetAt(i)
                        .is_ok_and(|uuid| profiles().iter().any(|p| p.matches(uuid, &name)))
                }) {
                    return Ok(());
                }
            }
            let address = args.BluetoothAddress()?;
            if let Ok(mut devices) = seen.lock() {
                let index = match devices.iter().position(|(a, _)| *a == address) {
                    Some(i) if devices[i].1.is_empty() && !name.is_empty() => {
                        devices[i].1 = name.clone();
                        i
                    }
                    Some(_) => return Ok(()),
                    None if devices.len() < 64 => {
                        devices.push((address, name.clone()));
                        devices.len() - 1
                    }
                    None => return Ok(()),
                };
                let _ = events.send(json!({"kind":"found","index":index,"name":name}));
            }
            Ok(())
        }))?;
        let scan = Self {
            watcher,
            token,
            addresses,
        };
        scan.watcher.Start()?;
        Ok(scan)
    }
}

struct Link {
    device: BluetoothLEDevice,
    service: GattDeviceService,
    state: GattCharacteristic,
    command: Option<GattCharacteristic>,
    profile: &'static Profile,
    subscriptions: Vec<(GattCharacteristic, i64)>,
    loss_token: Option<i64>,
}
impl Drop for Link {
    fn drop(&mut self) {
        if let Some(t) = self.loss_token.take() {
            let _ = self.device.RemoveConnectionStatusChanged(t);
        }
        for (input, token) in self.subscriptions.drain(..) {
            let _ = input.RemoveValueChanged(token);
        }
        let _ = self.service.Close();
        let _ = self.device.Close();
    }
}
fn characteristic(service: &GattDeviceService, id: GUID) -> WinResult<GattCharacteristic> {
    service
        .GetCharacteristicsForUuidAsync(id)?
        .join()?
        .Characteristics()?
        .GetAt(0)
}
impl Link {
    fn open(
        device: BluetoothLEDevice,
        service: GattDeviceService,
        profile: &'static Profile,
        events: Events,
        clock: Instant,
    ) -> WinResult<Self> {
        let state = characteristic(&service, GUID::try_from(profile.state.as_str())?)?;
        let command = match profile.command.as_deref() {
            Some(id) if id == profile.state => Some(state.clone()),
            Some(id) => Some(characteristic(&service, GUID::try_from(id)?)?),
            None if profile.verify_by_turn => None,
            None if state
                .CharacteristicProperties()?
                .contains(GattCharacteristicProperties::Read) =>
            {
                None
            }
            None => return Err(::windows::core::Error::empty()),
        };
        if let Some(c) = &command {
            let props = c.CharacteristicProperties()?;
            if !props.contains(GattCharacteristicProperties::Write)
                && !props.contains(GattCharacteristicProperties::WriteWithoutResponse)
            {
                return Err(::windows::core::Error::empty());
            }
        }
        let mut link = Self {
            device,
            service,
            state,
            command,
            profile,
            subscriptions: Vec::new(),
            loss_token: None,
        };
        let loss = events.clone();
        link.loss_token =
            Some(link.device.ConnectionStatusChanged(&TypedEventHandler::<
                BluetoothLEDevice,
                ::windows::core::IInspectable,
            >::new(move |sender, _| {
                if sender.as_ref().is_some_and(|d| {
                    d.ConnectionStatus().ok() == Some(BluetoothConnectionStatus::Disconnected)
                }) {
                    let _ = loss.send(json!({"kind":"lost"}));
                }
                Ok(())
            }))?);
        let ordered = Arc::new(Mutex::new(()));
        link.subscribe(
            link.state.clone(),
            false,
            events.clone(),
            clock,
            ordered.clone(),
        )?;
        // A missing or unusable optional sensor must not prevent face turns.
        if let Some(id) = &profile.motion {
            if let Ok(sensor) = characteristic(&link.service, GUID::try_from(id.as_str())?) {
                let _ = link.subscribe(sensor, true, events, clock, ordered);
            }
        }
        Ok(link)
    }
    fn subscribe(
        &mut self,
        input: GattCharacteristic,
        motion: bool,
        events: Events,
        clock: Instant,
        ordered: Arc<Mutex<()>>,
    ) -> WinResult<()> {
        if !input
            .CharacteristicProperties()?
            .contains(GattCharacteristicProperties::Notify)
        {
            return Err(::windows::core::Error::empty());
        }
        let profile = self.profile;
        let channel = if motion { "motion" } else { "state" };
        let token = input.ValueChanged(&TypedEventHandler::<
            GattCharacteristic,
            GattValueChangedEventArgs,
        >::new(move |_, args| {
            let Ok(_order) = ordered.lock() else {
                return Ok(());
            };
            let at = clock.elapsed().as_secs_f64() * 1000.;
            let Some(args) = args.as_ref() else {
                return Ok(());
            };
            let buffer = args.CharacteristicValue()?;
            let size = buffer.Length()? as usize;
            if (5..=512).contains(&size) {
                let mut bytes = vec![0; size];
                DataReader::FromBuffer(&buffer)?.ReadBytes(&mut bytes)?;
                if profile.valid_packet(motion, &bytes) {
                    let _ = events
                        .send(json!({"kind":"packet","channel":channel,"at":at,"bytes":bytes}));
                }
            }
            Ok(())
        }))?;
        let status = input
            .WriteClientCharacteristicConfigurationDescriptorAsync(
                GattClientCharacteristicConfigurationDescriptorValue::Notify,
            )
            .and_then(|op| op.join());
        if !matches!(status, Ok(GattCommunicationStatus::Success)) {
            let _ = input.RemoveValueChanged(token);
            return Err(::windows::core::Error::empty());
        }
        self.subscriptions.push((input, token));
        Ok(())
    }
    fn write(&self, bytes: &[u8]) -> WinResult<bool> {
        let Some(command) = &self.command else {
            return Ok(false);
        };
        if !self.profile.accepts(bytes) {
            return Ok(false);
        }
        let props = command.CharacteristicProperties()?;
        let option = if props.contains(GattCharacteristicProperties::Write) {
            GattWriteOption::WriteWithResponse
        } else {
            GattWriteOption::WriteWithoutResponse
        };
        let writer = DataWriter::new()?;
        writer.WriteBytes(bytes)?;
        let buffer = writer.DetachBuffer()?;
        Ok(command.WriteValueWithOptionAsync(&buffer, option)?.join()?
            == GattCommunicationStatus::Success)
    }
}

struct Session {
    id: u32,
    events: Events,
    scan: Option<Scan>,
    link: Option<Arc<Link>>,
}
#[derive(Default)]
pub(crate) struct Radio(Mutex<Option<Session>>);
impl Radio {
    pub(super) fn scan(&self, id: u32, all: bool, events: Events) -> Result<Value> {
        let mut current = self.0.lock().map_err(|_| UNAVAILABLE)?;
        let scan = Scan::start(all, events.clone()).map_err(|_| UNAVAILABLE)?;
        *current = Some(Session {
            id,
            events,
            scan: Some(scan),
            link: None,
        });
        Ok(json!({"status":"ready"}))
    }
    pub(super) fn close(&self, id: u32) {
        if let Ok(mut current) = self.0.lock() {
            if current.as_ref().is_some_and(|s| s.id == id) {
                current.take();
            }
        }
    }
    pub(super) fn write(&self, id: u32, bytes: &[u8]) -> Result<()> {
        let link = self
            .0
            .lock()
            .map_err(|_| FAILED)?
            .as_ref()
            .filter(|s| s.id == id)
            .and_then(|s| s.link.clone())
            .ok_or(GONE)?;
        if link.write(bytes).unwrap_or(false) {
            Ok(())
        } else {
            Err(FAILED)
        }
    }
    fn select(&self, id: u32, index: u8) -> Result<(u64, String, Events)> {
        let mut current = self.0.lock().map_err(|_| FAILED)?;
        let session = current.as_mut().filter(|s| s.id == id).ok_or(GONE)?;
        let scan = session.scan.take().ok_or(GONE)?;
        let (address, name) = scan
            .addresses
            .lock()
            .map_err(|_| FAILED)?
            .get(index as usize)
            .cloned()
            .ok_or(GONE)?;
        Ok((address, name, session.events.clone()))
    }
}
pub(super) async fn connect(app: AppHandle, id: u32, index: u8) -> Result<Value> {
    let (address, name, events) = app.state::<Radio>().select(id, index)?;
    // Consent may require an owning UI thread. Wait for WinRT only off that thread.
    let (send, recv) = mpsc::sync_channel(1);
    app.run_on_main_thread(move || {
        let _ = send.send(BluetoothLEDevice::FromBluetoothAddressAsync(address));
    })
    .map_err(|_| FAILED)?;
    tauri::async_runtime::spawn_blocking(move || {
        let op = recv
            .recv_timeout(Duration::from_secs(10))
            .map_err(|_| FAILED)?
            .map_err(|_| FAILED)?;
        let device = op.join().map_err(|_| FAILED)?;
        let result = device.GetGattServicesAsync().and_then(|op| op.join()).map_err(|_| FAILED)?;
        match result.Status().map_err(|_| FAILED)? {
            GattCommunicationStatus::AccessDenied => return Ok(json!({"status":"denied"})),
            GattCommunicationStatus::Success => (),
            _ => return Err(FAILED),
        }
        let services = result.Services().map_err(|_| FAILED)?;
        let mut selected = None;
        for i in 0..services.Size().map_err(|_| FAILED)? {
            let service = services.GetAt(i).map_err(|_| FAILED)?;
            let uuid = service.Uuid().map_err(|_| FAILED)?;
            if let Some(profile) = profiles().iter().find(|p|p.matches(uuid,&name)) {
                if selected.is_some() { return Ok(json!({"status":"ambiguous"})); }
                selected = Some((service,profile));
            }
        }
        let Some((service,profile))=selected else {return Ok(json!({"status":"unsupported"}));};
        let clock = Instant::now();
        let Ok(link) = Link::open(device, service, profile, events, clock) else {
            return Ok(json!({"status":"unsupported"}));
        };
        let motion = profile.motion.as_deref().filter(|_| link.subscriptions.len() == 2);
        let initial = if profile.command.is_none() && !profile.verify_by_turn {
            let read = link.state.ReadValueWithCacheModeAsync(::windows::Devices::Bluetooth::BluetoothCacheMode::Uncached)
                .and_then(|op| op.join()).map_err(|_| FAILED)?;
            let buffer = read.Value().map_err(|_| FAILED)?;
            if buffer.Length().map_err(|_| FAILED)? != 20 { return Ok(json!({"status":"unsupported"})); }
            let mut bytes = [0u8;20];
            DataReader::FromBuffer(&buffer).and_then(|r|r.ReadBytes(&mut bytes)).map_err(|_| FAILED)?;
            Some(bytes)
        } else {None};
        let radio = app.state::<Radio>();
        let mut current = radio.0.lock().map_err(|_| FAILED)?;
        let session = current.as_mut().filter(|s| s.id == id).ok_or(GONE)?;
        session.link = Some(Arc::new(link));
        let mac = address.to_be_bytes()[2..]
            .iter()
            .map(|b| format!("{b:02X}"))
            .collect::<Vec<_>>()
            .join(":");
        Ok(json!({"service":profile.service,"state":profile.state,"command":profile.command,
            "motion":motion,"verifyByTurn":profile.verify_by_turn,
            "name":name,"initial":initial,"address":profile.address,"mac":profile.address.then_some(mac),
            "clock":clock.elapsed().as_secs_f64()*1000.}))
    })
    .await
    .map_err(|_| FAILED)?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn smartcube_endpoints_and_commands_are_bounded() {
        let mut ids = std::collections::HashSet::new();
        for p in profiles() {
            let service = GUID::try_from(p.service.as_str()).unwrap();
            assert!(ids.insert(service.to_u128()));
            assert!(GUID::try_from(p.state.as_str()).is_ok());
            assert!(p.matches(service, &p.prefixes[0]));
            assert_eq!(p.matches(service, ""), !p.require_name);
            assert!(!p.matches(GUID::zeroed(), &p.prefixes[0]));
            assert!(!p.accepts(&[]) && !p.accepts(&[0; 65]));
            assert!(!p.accepts(&[53]), "reset must never be sent");
            if let Some(id) = &p.command {
                assert!(GUID::try_from(id.as_str()).is_ok());
                if p.single.is_empty() {
                    assert!(p.address && !p.accepts(&[51]));
                    assert!(p.writes.iter().all(|n| matches!(n, 16 | 20 | 32)));
                } else {
                    assert!(!p.address && p.accepts(&[51]) && !p.accepts(&[0; 20]));
                }
            } else {
                assert!(!p.address && p.writes.is_empty() && p.single.is_empty());
            }
        }
        assert_eq!(ids.len(), 7);
    }

    #[test]
    fn turn_only_service_has_no_commands_and_separate_sensor_frames() {
        let p = profiles().iter().find(|p| p.verify_by_turn).unwrap();
        assert!(p.require_name && p.named("MHC_TEST") && !p.named("Other"));
        assert!(p.command.is_none() && !p.address && (0..=64).all(|n| !p.accepts(&vec![0; n])));
        assert_ne!(p.motion.as_ref(), Some(&p.state));
        assert!(GUID::try_from(p.motion.as_deref().unwrap()).is_ok());
        assert!(p.valid_packet(false, &[1, 0, 0, 0, 0, 0, 72]));
        assert!(!p.valid_packet(false, &[2, 0, 0, 0, 0, 0, 72]));
        assert!(!p.valid_packet(false, &[0; 20]));
        assert!(p.valid_packet(true, &[0; 20]));
        assert!(!p.valid_packet(true, &[0; 19]));
        assert!(!p.valid_packet(true, &[0; 21]));
        assert!(profiles()
            .iter()
            .filter(|other| !other.verify_by_turn)
            .all(|other| !other.valid_packet(true, &[0; 20])));
    }
}
