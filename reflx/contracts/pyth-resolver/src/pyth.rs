//! Verify and decode a Pyth Pro (Lazer) LE-ECDSA update on Soroban.
//!
//! Adapted from pyth-lazer-stellar-sdk 0.5.0 (https://github.com/pyth-network/pyth-lazer-public,
//! Apache-2.0), which targets soroban-sdk 26. The verifier call and the payload layout are
//! unchanged; this copy reads only what a settlement needs and returns one feed's price.

use crate::types::Error;
use soroban_sdk::{vec, Address, Bytes, Env, IntoVal, Symbol};

const PAYLOAD_MAGIC: u32 = 2_479_346_549;

pub struct Price {
    /// Microseconds.
    pub timestamp: u64,
    pub channel: u32,
    pub price: i64,
    pub exponent: Option<i16>,
}

/// Verifies `data` with the deployed `pyth-lazer-stellar` verifier, then reads feed `feed` from
/// the verified payload. Only bytes returned by the verifier are parsed.
pub fn verified_price(env: &Env, verifier: &Address, data: &Bytes, feed: u32) -> Result<Price, Error> {
    let call = env.try_invoke_contract::<Bytes, soroban_sdk::Error>(
        verifier,
        &Symbol::new(env, "verify_update"),
        vec![env, data.into_val(env)],
    );
    let payload = match call {
        Ok(Ok(bytes)) => bytes,
        _ => return Err(Error::Unverified),
    };
    parse(&payload, feed)
}

struct Reader<'a> {
    data: &'a Bytes,
    at: u32,
}

impl Reader<'_> {
    fn bytes<const N: usize>(&mut self) -> Result<[u8; N], Error> {
        let mut out = [0u8; N];
        for byte in out.iter_mut() {
            *byte = self.data.get(self.at).ok_or(Error::Unverified)?;
            self.at += 1;
        }
        Ok(out)
    }
    fn u8(&mut self) -> Result<u8, Error> {
        Ok(self.bytes::<1>()?[0])
    }
    fn u16(&mut self) -> Result<u16, Error> {
        Ok(u16::from_le_bytes(self.bytes()?))
    }
    fn u32(&mut self) -> Result<u32, Error> {
        Ok(u32::from_le_bytes(self.bytes()?))
    }
    fn u64(&mut self) -> Result<u64, Error> {
        Ok(u64::from_le_bytes(self.bytes()?))
    }
    /// A flag byte, then a u64 when the flag is set.
    fn flagged_u64(&mut self) -> Result<(), Error> {
        if self.u8()? != 0 {
            self.u64()?;
        }
        Ok(())
    }
}

/// Payload: magic u32, timestamp u64 (µs), channel u8, feed count u8, then per feed:
/// id u32, property count u8, and per property an id u8 and its value.
pub fn parse(payload: &Bytes, wanted: u32) -> Result<Price, Error> {
    let mut r = Reader { data: payload, at: 0 };
    if r.u32()? != PAYLOAD_MAGIC {
        return Err(Error::Unverified);
    }
    let timestamp = r.u64()?;
    let channel = r.u8()? as u32;
    let mut found: Option<(Option<i64>, Option<i16>)> = None;
    for _ in 0..r.u8()? {
        let id = r.u32()?;
        let (mut price, mut exponent) = (None, None);
        for _ in 0..r.u8()? {
            match r.u8()? {
                // price, best bid, best ask, confidence, ema price, ema confidence: u64, 0 = none
                0 => price = Some(r.u64()? as i64).filter(|p| *p != 0),
                1 | 2 | 5 | 10 | 11 => {
                    r.u64()?;
                }
                // publisher count, market session
                3 | 9 => {
                    r.u16()?;
                }
                4 => exponent = Some(r.u16()? as i16),
                // funding rate, funding timestamp, funding interval, feed update timestamp
                6 | 7 | 8 | 12 => r.flagged_u64()?,
                // update market session: flag, then u16
                13 => {
                    if r.u8()? != 0 {
                        r.u16()?;
                    }
                }
                _ => return Err(Error::Unverified),
            }
        }
        if id == wanted {
            found = Some((price, exponent));
        }
    }
    if r.at != payload.len() {
        return Err(Error::Unverified);
    }
    let (price, exponent) = found.ok_or(Error::MissingPrice)?;
    Ok(Price { timestamp, channel, price: price.ok_or(Error::MissingPrice)?, exponent })
}
