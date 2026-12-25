#!/usr/bin/env python3
import struct, zlib
PATH = r"F:\EVAKUATOR_SOUTH_INDIA_DATA\osm\southern-zone-latest.osm.pbf"

def read_varint(buf, pos):
    r=0;s=0
    while True:
        x=buf[pos];pos+=1
        r|=(x&0x7f)<<s
        if not x&0x80:return r,pos
        s+=7

with open(PATH,"rb") as f: data=f.read()
print("filesize",len(data))
print("first 48 bytes:", data[:48].hex())
print()
# Walk tags from pos 0, printing abs pos, tag, fn, wt, value
pos=4
for i in range(25):
    if pos>=len(data): break
    tag,pos2=read_varint(data,pos)
    fn=tag>>3;wt=tag&7
    if wt==0:
        v,pos3=read_varint(data,pos2)
        print(f"pos={pos} tag=0x{tag:02x} fn={fn} wt={wt} varint={v}")
        pos=pos3
    elif wt==2:
        ln,pos3=read_varint(data,pos2)
        val=data[pos3:pos3+ln]
        print(f"pos={pos} tag=0x{tag:02x} fn={fn} wt={wt} len={ln} val={val[:20].hex()}")
        pos=pos3+ln
    elif wt==1:
        print(f"pos={pos} tag=0x{tag:02x} fn={fn} wt={wt} fixed64")
        pos=pos2+8
    elif wt==5:
        print(f"pos={pos} tag=0x{tag:02x} fn={fn} wt={wt} fixed32")
        pos=pos2+4
    else:
        print(f"pos={pos} tag=0x{tag:02x} fn={fn} wt={wt} UNKNOWN");break
print("...stopped at pos",pos)
print("byte at pos 24:", data[24:28].hex(), "(78 9c = zlib?)")
