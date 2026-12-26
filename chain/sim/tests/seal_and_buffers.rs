//! Numeric invariants from HANDOVER.md: four drawing buffers, the witness
//! split, and the seal arithmetic. Uses the public crate API where it is
//! exported, and the C length exports for the private CEL1 and FLD1 buffers.

use space_sim::{
    cellmap_len, cellmap_ptr, field_len, field_ptr, field_sample, ladder, ladder_len, roof, roof_len,
};

const CEL1_BYTES: usize = 24 + 18 * 40;
const FLD1_BYTES: usize = 16 + 507 * 32;
const ROOF_BYTES: usize = 28 + 507 * 40;
const LAD1_BYTES: usize = 44 + 1184 * 32;

const PACKAGE_BYTES: u64 = 2_097_152;
const WITNESS_PAYLOAD: u64 = 397_333;
const LAST_WITNESS: u64 = 110_487;

const SEAL_LINE: usize = 64;
const SEAL_REPEATS: usize = 491_520;
const SEAL_BYTES: usize = 31_457_280;
const DENSE_BYTES: usize = 262_144;
const REFUSED_BYTES: usize = 3_145_728;
const SEAL_HEAD: usize = 40;
const GCM_TAG: usize = 16;

fn copy_c_buffer(len: i32, ptr: *const u8) -> Vec<u8> {
    assert!(len > 0);
    assert!(!ptr.is_null());
    unsafe { std::slice::from_raw_parts(ptr, len as usize).to_vec() }
}

#[test]
fn four_distinct_buffers() {
    assert_eq!(CEL1_BYTES, 744);
    assert_eq!(FLD1_BYTES, 16_240);
    assert_eq!(ROOF_BYTES, 20_308);
    assert_eq!(LAD1_BYTES, 37_932);

    let sizes = [CEL1_BYTES, FLD1_BYTES, ROOF_BYTES, LAD1_BYTES];
    for i in 0..sizes.len() {
        for j in (i + 1)..sizes.len() {
            assert_ne!(sizes[i], sizes[j]);
        }
    }

    let roof_bytes = roof(0.0);
    assert_eq!(&roof_bytes[..4], b"ROOF");
    assert_eq!(roof_bytes.len(), ROOF_BYTES);
    assert_eq!(roof_len(0.0) as usize, ROOF_BYTES);

    let ladder_bytes = ladder(0.0);
    assert_eq!(&ladder_bytes[..4], b"LAD1");
    assert_eq!(ladder_bytes.len(), LAD1_BYTES);
    assert_eq!(ladder_len(0.0) as usize, LAD1_BYTES);

    let cell_len = cellmap_len(0.0);
    let cell_bytes = copy_c_buffer(cell_len, cellmap_ptr());
    assert_eq!(&cell_bytes[..4], b"CEL1");
    assert_eq!(cell_bytes.len(), CEL1_BYTES);

    let field_len_bytes = field_len(0.0);
    let field_bytes = copy_c_buffer(field_len_bytes, field_ptr());
    assert_eq!(&field_bytes[..4], b"FLD1");
    assert_eq!(field_bytes.len(), FLD1_BYTES);

    let live = [
        cell_bytes.len(),
        field_bytes.len(),
        roof_bytes.len(),
        ladder_bytes.len(),
    ];
    for i in 0..live.len() {
        for j in (i + 1)..live.len() {
            assert_ne!(live[i], live[j]);
        }
    }

    let center = field_sample(0, 0, 0, 0.0);
    assert_eq!(center[0], 0.0);
    assert_eq!(center[1], 0.0);
    assert_eq!(center[2], 0.0);
}

#[test]
fn witness_split_is_six_transactions() {
    assert_eq!(PACKAGE_BYTES, 5 * WITNESS_PAYLOAD + LAST_WITNESS);
    assert_eq!(PACKAGE_BYTES - 5 * WITNESS_PAYLOAD, LAST_WITNESS);
    assert_eq!((PACKAGE_BYTES + WITNESS_PAYLOAD - 1) / WITNESS_PAYLOAD, 6);
    assert!(LAST_WITNESS < WITNESS_PAYLOAD);
    assert!(LAST_WITNESS > 0);
}

#[test]
fn seal_sizes_match_the_handover() {
    assert_eq!(ROOF_BYTES, 20_308);
    assert_eq!(SEAL_LINE * SEAL_REPEATS, SEAL_BYTES);
    assert_eq!(SEAL_BYTES, 20_308 * 1_549 + 188);

    let text = b"nmp3 cell q=0 r=0 u=-1 0 1 step +1\n";
    assert_eq!(text.len(), 35);
    assert_eq!(35 + 29, SEAL_LINE);
    let mut line = [0u8; SEAL_LINE];
    line[..text.len()].copy_from_slice(text);
    assert_eq!(&line[..35], text);
    assert!(line[35..].iter().all(|&b| b == 0));

    assert_eq!(4 + 4 + 4 + 16 + 12, SEAL_HEAD);
    assert_eq!(GCM_TAG, 16);

    assert!(DENSE_BYTES > ROOF_BYTES);
    assert!(DENSE_BYTES < PACKAGE_BYTES as usize);
    assert!(REFUSED_BYTES > PACKAGE_BYTES as usize);
}
