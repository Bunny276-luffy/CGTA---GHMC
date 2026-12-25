#!/usr/bin/env python3
import zlib, struct

PATH = r"F:\EVAKUATOR_SOUTH_INDIA_DATA\osm\southern-zone-latest.osm.pbf"

def read_varint(buf,pos):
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
n=len(data)

# Scan for zlib magic 78 9c and decompress each stream via unused_data chaining.
offset=0; block=0; total_nodes=0; total_ways=0
while True:
    idx=data.find(b'\x78\x9c', offset)
    if idx<0: break
    # there may be a 1a length prefix just before; find it by scanning back a few bytes
    d=zlib.decompressobj()
    try:
        out=d.decompress(data[idx:])
    except zlib.error as e:
        print(f"block {block}: zlib error at {idx}: {e}")
        break
    consumed = (len(data)-idx) - len(d.unused_data)
    # Parse PrimitiveBlock
    try:
        pfields,_=decode_fields(out,0,len(out))
        st=pfields.get(1,[b""])[0]
        stf,_=decode_fields(st,0,len(st))
        strings=stf.get(1,[])
        groups=pfields.get(2,[])
        nn=nw=0
        for g in groups:
            gf,_=decode_fields(g,0,len(g))
            nn+=len(gf.get(1,[]))  # nodes (dense or regular)
            nw+=len(gf.get(3,[]))  # ways
        total_nodes+=nn; total_ways+=nw
        print(f"block {block}: zlib@ {idx} consumed={consumed} raw={len(out)} strings={len(strings)} groups={len(groups)} nodes={nn} ways={nw}")
    except Exception as e:
        print(f"block {block}: parse error at {idx}: {e}")
    block+=1
    offset=idx+consumed
    if offset>=n: break
    if block>200000: break

print(f"\nTOTAL blocks={block} nodes={total_nodes} ways={total_ways}")
