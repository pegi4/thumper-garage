"""Scan a side-view silhouette: for each row, list dark runs; helps locate wheel extents.
python3 -I wheelscan.py img y0 y1 step thresh"""
import sys
from PIL import Image
im=Image.open(sys.argv[1]).convert("L"); W,H=im.size
y0,y1,st,th=map(int,sys.argv[2:6]); px=im.load()
print("size",W,H)
for y in range(y0,y1,st):
    runs=[];inrun=False
    for x in range(W):
        d=px[x,y]<th
        if d and not inrun: s=x;inrun=True
        if not d and inrun:
            if x-s>6: runs.append((s,x-1))
            inrun=False
    print(y,runs)
