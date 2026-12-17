#!/bin/bash
# Render the manual pages cited in service-data.json / MODELING-SHEET.md to pages/ (PNG). Run via tools/heavy.sh.
D=/home/pegi4/Documents/motors3d/research/yamaha-fz6-fazer; R=$D/raw; P=$D/pages; mkdir -p $P
r(){ # pdf prefix dpi pages...
  pdf=$1; pre=$2; dpi=$3; shift 3
  for p in "$@"; do o=$(printf "%s_p-%03d" $pre $p); [ -s $P/$o.png ] || pdftoppm -r $dpi -f $p -l $p -png -singlefile "$pdf" $P/$o; done; }
r $R/unz-5vx-28197-10/5vx-28197-10.pdf SM-5VX-28197-10 110 17 18 28 29 30 31 32 33 34 35 36 37 38 39 40 41 42 43 45 46 47 48 49 52 53 56 63 64 65 66 67 68 69 70 71 72 73 74 75 86 89 99 101 102 113 222 223
r $R/fazer-hispania/5vx-28197-11.pdf SM-5VX-28197-11 110 7 8
r $R/fazer-hispania/5vx-28197-s3.pdf SM-5VX-28197-S3 110 10 11
r $R/unz-1b31-as1/1b31-as1.pdf SM-1B31-AS1 110 9
r $R/fazer-hispania/fz6-s_2004_u5vxs1_2.pdf OM-5VX-28199-S1 110 82 83 84
r $R/fazer-hispania/fz6-s_2005_u5vxs2.pdf OM-5VX-28199-S2 110 82 83 84
r $R/fazer-hispania-brochures/2004-fz6_fazer-english.pdf BRO-3MC-IMB07001-04E 110 1 2 3 4
r $R/fazer-hispania/fz6fazer_2005_5vx6.pdf PC-1D5VX-352S1 110 5 6 22 23
r $R/fazer-hispania/fz6fazer_2006_5vxb_Europa_Surafrica_Australia.pdf PC-1E5VX-300E1 110 5 6 22 62
r $R/fazer-hispania/fz6fazerabs_2006_4p51.pdf PC-1E4P5-352S1 110 6
r $R/fazer-hispania/tabla_de_velocidad_yamaha_fz6.pdf CLUB-speed-table 110 1
