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

def decode_fields(buf,pos,end):
    fields={}
    while pos<end:
        tag,pos=read_varint(buf,pos);fn=tag>>3;wt=tag&7
        if wt==0:
            v,pos=read_varint(buf,pos);fields.setdefault(fn,[]).append(v)
        elif wt==1:pos+=8;fields.setdefault(fn,[]).append(0)
        elif wt==2:
            ln,pos=read_varint(buf,pos);fields.setdefault(fn,[]).append(buf[pos:pos+ln]);pos+=ln
        elif wt==5:pos+=4;fields.setdefault(fn,[]).append(0)
        else:raise ValueError(f"wt {wt}")
    return fields

with open(PATH,"rb") as f: data=f.read()
print("filesize",len(data))
pos=0;block=0
while pos<len(data) and block<4:
    if pos+4>len(data):break
    hdr_len=struct.unpack_from(">I",data,pos)[0]
    if hdr_len<1 or hdr_len>100000:
        print(f"block {block}: bad hdr_len {hdr_len} at {pos}");break
    hs=pos+4;he=hs+hdr_len
    hf=decode_fields(data,hs,he)
    otype=b"".join(hf.get(1,[b""]))
    ds=hf.get(2,[None])[0]
    bs=he;be=bs+(ds or 0)
    body=data[bs:be]
    try: raw=zlib.decompress(body); kind="zlib"
    except Exception: raw=body; kind="raw"
    print(f"block {block}: hdr_len={hdr_len} type={otype} datasize={ds} body={kind} rawlen={len(raw)}")
    if kind=="zlib" and raw[:2]==b'\x0a\x08':
        print("   -> looks like PrimitiveBlock")
    pos=be;block+=1
print("next pos:",pos,"remaining:",len(data)-pos)
