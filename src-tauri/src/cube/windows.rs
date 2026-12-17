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

const SERVICE: GUID = GUID::from_u128(0x00000010_0000_fff7_fff6_fff5fff4fff0);
const COMMAND: GUID = GUID::from_u128(0x0000fff5_0000_1000_8000_00805f9b34fb);
const STATE: GUID = GUID::from_u128(0x0000fff6_0000_1000_8000_00805f9b34fb);
const GONE: &str = "Cube selection expired.";
type Events = Channel<Value>;

struct Scan {
    watcher: BluetoothLEAdvertisementWatcher,
    token: i64,
    addresses: Arc<Mutex<Vec<u64>>>,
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
        let addresses = Arc::new(Mutex::new(Vec::new()));
        let seen = addresses.clone();
        let token=watcher.Received(&TypedEventHandler::<BluetoothLEAdvertisementWatcher,BluetoothLEAdvertisementReceivedEventArgs>::new(move |_,args|{
            let Some(args)=args.as_ref() else{return Ok(())};
            let name=args.Advertisement()?.LocalName()?.to_string();
            if !all && !name.to_ascii_uppercase().starts_with("GAN"){return Ok(())}
            let address=args.BluetoothAddress()?;
            if let Ok(mut devices)=seen.lock(){
                if devices.len()<64 && !devices.contains(&address){
                    let index=devices.len();
                    devices.push(address);
                    let _=events.send(json!({"kind":"found","index":index,"name":name.chars().take(48).collect::<String>()}));
                }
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
    command: GattCharacteristic,
    value_token: Option<i64>,
    loss_token: Option<i64>,
}
impl Drop for Link {
    fn drop(&mut self) {
        if let Some(t) = self.loss_token.take() {
            let _ = self.device.RemoveConnectionStatusChanged(t);
        }
        if let Some(t) = self.value_token.take() {
            let _ = self.state.RemoveValueChanged(t);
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
    fn open(device: BluetoothLEDevice, events: Events, clock: Instant) -> WinResult<Self> {
        let service = device
            .GetGattServicesForUuidAsync(SERVICE)?
            .join()?
            .Services()?
            .GetAt(0)?;
        let state = characteristic(&service, STATE)?;
        let command = characteristic(&service, COMMAND)?;
        let mut link = Self {
            device,
            service,
            state,
            command,
            value_token: None,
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
        let ordered = Mutex::new(());
        link.value_token = Some(link.state.ValueChanged(&TypedEventHandler::<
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
            if (16..=512).contains(&size) {
                let mut bytes = vec![0; size];
                DataReader::FromBuffer(&buffer)?.ReadBytes(&mut bytes)?;
                let _ = events.send(json!({"kind":"packet","at":at,"bytes":bytes}));
            }
            Ok(())
        }))?);
        let status = link
            .state
            .WriteClientCharacteristicConfigurationDescriptorAsync(
                GattClientCharacteristicConfigurationDescriptorValue::Notify,
            )?
            .join()?;
        if status != GattCommunicationStatus::Success {
            return Err(::windows::core::Error::empty());
        }
        Ok(link)
    }
    fn write(&self, bytes: &[u8]) -> WinResult<bool> {
        let props = self.command.CharacteristicProperties()?;
        let option = if props.contains(GattCharacteristicProperties::Write) {
            GattWriteOption::WriteWithResponse
        } else {
            GattWriteOption::WriteWithoutResponse
        };
        let writer = DataWriter::new()?;
        writer.WriteBytes(bytes)?;
        let buffer = writer.DetachBuffer()?;
        Ok(self
            .command
            .WriteValueWithOptionAsync(&buffer, option)?
            .join()?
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
    fn select(&self, id: u32, index: u8) -> Result<(u64, Events)> {
        let mut current = self.0.lock().map_err(|_| FAILED)?;
        let session = current.as_mut().filter(|s| s.id == id).ok_or(GONE)?;
        let scan = session.scan.take().ok_or(GONE)?;
        let address = *scan
            .addresses
            .lock()
            .map_err(|_| FAILED)?
            .get(index as usize)
            .ok_or(GONE)?;
        Ok((address, session.events.clone()))
    }
}
pub(super) async fn connect(app: AppHandle, id: u32, index: u8) -> Result<Value> {
    let (address, events) = app.state::<Radio>().select(id, index)?;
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
        let clock = Instant::now();
        let link = Link::open(device, events, clock)
            .map_err(|_| "Could not subscribe to a GAN Gen4 cube.")?;
        let radio = app.state::<Radio>();
        let mut current = radio.0.lock().map_err(|_| FAILED)?;
        let session = current.as_mut().filter(|s| s.id == id).ok_or(GONE)?;
        session.link = Some(Arc::new(link));
        let mac = address.to_be_bytes()[2..]
            .iter()
            .map(|b| format!("{b:02X}"))
            .collect::<Vec<_>>()
            .join(":");
        Ok(json!({"mac":mac,"clock":clock.elapsed().as_secs_f64()*1000.}))
    })
    .await
    .map_err(|_| FAILED)?
}
