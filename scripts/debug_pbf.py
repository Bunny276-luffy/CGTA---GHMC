#!/usr/bin/env python3
"""Debug the OSM PBF block structure."""
import struct
import zlib

PATH = r"F:\EVAKUATOR_SOUTH_INDIA_DATA\osm\southern-zone-latest.osm.pbf"

def read_varint(buf, pos):
    result = 0
    shift = 0
    while pos < len(buf):
        b = buf[pos]; pos += 1
        result |= (b & 0x7F) << shift
        if not (b & 0x80):
            return result, pos
        shift += 7
    raise ValueError("truncated varint")

def decode_fields(buf):
    fields = {}
    pos = 0; n = len(buf)
    while pos < n:
        tag, pos = read_varint(buf, pos)
        fn = tag >> 3; wt = tag & 0x07
        if wt == 0:
            v, pos = read_varint(buf, pos); fields.setdefault(fn, []).append(v)
        elif wt == 1:
            v = struct.unpack_from("<d", buf, pos)[0]; pos += 8; fields.setdefault(fn, []).append(v)
        elif wt == 2:
            ln, pos = read_varint(buf, pos); v = buf[pos:pos+ln]; pos += ln; fields.setdefault(fn, []).append(v)
        elif wt == 5:
            v = struct.unpack_from("<f", buf, pos)[0]; pos += 4; fields.setdefault(fn, []).append(v)
        else:
            raise ValueError(f"wt {wt}")
    return fields

with open(PATH, "rb") as f:
    for blk in range(6):
        hdr_len_bytes = f.read(4)
        if len(hdr_len_bytes) < 4:
            print("EOF at block", blk); break
        (hdr_len,) = struct.unpack("<I", hdr_len_bytes)
        header_buf = f.read(hdr_len)
        print(f"\n=== BLOCK {blk} ===")
        print(f"header_len={hdr_len}, header bytes read={len(header_buf)}")
        print("header first 64 bytes:", header_buf[:64].hex())
        try:
            hf = decode_fields(header_buf)
            print("header fields:", {k: (v[:3] if k == 2 else v) for k, v in hf.items()})
        except Exception as e:
            print("header decode error:", e)
            break
        datasizes = hf.get(2, [])
        if not datasizes:
            print("NO datasize in header!"); break
        datasize = datasizes[0]
        print("datasize (blob length) =", datasize)
        blob_buf = f.read(datasize)
        print("blob bytes read =", len(blob_buf))
        try:
            bf = decode_fields(blob_buf)
            print("blob field numbers present:", sorted(bf.keys()))
            for k in sorted(bf.keys()):
                v = bf[k]
                if k in (1, 2, 3):
                    print(f"  field {k}: len={len(v[0]) if v and isinstance(v[0], (bytes, bytearray)) else 'n/a'}")
            # decompress zlib
            if 2 in bf:
                try:
                    data = zlib.decompress(bf[2][0])
                    print("  zlib decompressed ->", len(data), "bytes; first 32:", data[:32].hex())
                    pf = decode_fields(data)  # PrimitiveBlock
                    print("  primitiveblock fields:", sorted(pf.keys()))
                    st = pf.get(1, [])
                    if st:
                        stf = decode_fields(st[0])
                        strs = stf.get(1, [])
                        print("  stringtable count:", len(strs), "first:", [s[:20] for s in strs[:5]])
                    groups = pf.get(2, [])
                    print("  primitivegroup count:", len(groups))
                    for gi, g in enumerate(groups[:3]):
                        gf = decode_fields(g)
                        print(f"    group {gi} fields:", sorted(gf.keys()))
                        for fk in sorted(gf.keys()):
                            print(f"      field {fk}: count={len(gf[fk])}")
                except Exception as e:
                    print("  zlib/decode error:", e)
        except Exception as e:
            print("blob decode error:", e)
