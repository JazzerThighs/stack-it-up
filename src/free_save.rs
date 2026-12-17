//! The Free Placement board has its own save format. The UI owns the queue and
//! supplies fresh rule bits and a random face on every placement. Only the last
//! eligible gravity plane affects a later move.
use crate::{engine::State, pieces::PIECE_COUNT};

const MAGIC: u32 = u32::from_le_bytes(*b"FREE");
const VERSION: u32 = 1;
pub const WORDS: usize = 5 + 27 + 27;

pub fn encode(s: &State) -> [u32; WORDS] {
    let mut words = [0; WORDS];
    let plane = s.gravity_plane.map_or(0, |p| p as u32 + 1);
    words[..5].copy_from_slice(&[MAGIC, VERSION, s.pieces, s.clears, plane]);
    words[5..32].copy_from_slice(&s.board.map(u32::from));
    words[32..].copy_from_slice(&s.ids);
    words
}

pub fn decode(words: &[u32]) -> Option<State> {
    if words.len() != WORDS || words[..2] != [MAGIC, VERSION] {
        return None;
    }
    let mut s = State::empty(1);
    s.pieces = words[2];
    s.clears = words[3];
    s.score = s.clears.checked_mul(500)?;
    s.gravity_plane = match words[4] {
        0 => None,
        plane @ 1..=9 if s.clears > 0 => Some(plane as usize - 1),
        _ => return None,
    };
    s.ids.copy_from_slice(&words[32..]);
    for (i, &piece) in words[5..32].iter().enumerate() {
        let id = s.ids[i];
        if piece > PIECE_COUNT as u32 || (piece == 0) != (id == 0) || id > s.pieces {
            return None;
        }
        s.board[i] = piece as u8;
        if id != 0 {
            // Gravity can split a group or move a plane. Its surviving cells
            // still belong to a single physical piece of at most four cubies.
            let mut count = 0;
            for j in 0..=i {
                if s.ids[j] == id {
                    count += 1;
                    if count > 4 || s.board[j] != s.board[i] {
                        return None;
                    }
                }
            }
        }
    }
    // A ring clears at least eight cells. Intersecting planes can count the
    // same cell up to three times in one simultaneous clear.
    let cleared = (u64::from(s.pieces) * 4).checked_sub(u64::from(s.occupied().count_ones()))?;
    let planes = u64::from(s.clears);
    if cleared > planes * 9 || cleared * 3 < planes * 8 || (planes > 0 && cleared < 8) {
        return None;
    }
    Some(s)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validate_free_board_before_replacing_it() {
        let mut s = State::empty(1);
        assert_eq!(encode(&decode(&encode(&s)).unwrap()), encode(&s));
        s.pieces = 3;
        s.clears = 1;
        s.gravity_plane = Some(8);
        s.board[..3].copy_from_slice(&[2, 3, 3]);
        s.ids[..3].copy_from_slice(&[1, 3, 3]);
        let saved = encode(&s);
        assert_eq!(encode(&decode(&saved).unwrap()), saved);
        assert!(decode(&saved[1..]).is_none());
        for (index, value) in [
            (0, 0),
            (1, 2),
            (2, 4),
            (3, 0),
            (4, 10),
            (5, 0),
            (6, 10),
            (7, 4),
            (32, 4),
            (33, 0),
            (35, 1),
        ] {
            let mut bad = saved;
            bad[index] = value;
            assert!(decode(&bad).is_none(), "word {index}");
        }
    }
}
