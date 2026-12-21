/// Reads the little-endian numbers and null-terminated strings that query replies are made of.
pub(super) struct Reader<'a>(pub(super) &'a [u8]);

impl<'a> Reader<'a> {
  pub(super) fn bytes(&mut self, len: usize) -> Option<&'a [u8]> {
    if self.0.len() < len {
      return None;
    }
    let (taken, rest) = self.0.split_at(len);
    self.0 = rest;
    Some(taken)
  }

  pub(super) fn u8(&mut self) -> Option<u8> {
    self.bytes(1).map(|b| b[0])
  }

  pub(super) fn u16(&mut self) -> Option<u16> {
    self.bytes(2).map(|b| u16::from_le_bytes([b[0], b[1]]))
  }

  pub(super) fn u32(&mut self) -> Option<u32> {
    self.bytes(4).map(|b| u32::from_le_bytes([b[0], b[1], b[2], b[3]]))
  }

  pub(super) fn cstring(&mut self) -> Option<&'a [u8]> {
    let end = self.0.iter().position(|&b| b == 0)?;
    let text = &self.0[..end];
    self.0 = &self.0[end + 1..];
    Some(text)
  }

  pub(super) fn string(&mut self) -> Option<String> {
    self.cstring().map(|text| String::from_utf8_lossy(text).into_owned())
  }
}

/// Undoes the escaping DayZ applies to its binary rules to keep 0x00 out of them.
pub(super) fn unescape(data: &[u8]) -> Vec<u8> {
  let mut out = Vec::with_capacity(data.len());
  let mut bytes = data.iter();
  while let Some(&byte) = bytes.next() {
    if byte != 0x01 {
      out.push(byte);
      continue;
    }
    match bytes.next() {
      Some(0x01) => out.push(0x01),
      Some(0x02) => out.push(0x00),
      Some(0x03) => out.push(0xFF),
      _ => {}
    }
  }
  out
}

/// Reads one packet of a reply split over several: which part it is, how many parts there are, and its data.
pub(super) fn split_part(packet: &[u8]) -> Option<(u8, u8, &[u8])> {
  let mut reader = Reader(packet.get(4..)?);
  // A set high bit on the reply's id means the parts are compressed, which DayZ doesn't do.
  if reader.u32()? & 0x8000_0000 != 0 {
    return None;
  }
  let total = reader.u8()?;
  let number = reader.u8()?;
  reader.u16()?; // largest packet size
  Some((number, total, reader.0))
}
