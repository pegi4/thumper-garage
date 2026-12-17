#!/usr/bin/env bash
cd "$(dirname "$0")/../raw/dvotaktol"
for k in navodilo-za-uporabo-in-vzdrzevanje-motornega-kolesa-tomos-colibri-15-sl navodilo-za-uporabo-in-vzdrzevanje-motornega-kolesa-tomos-sprint tehnicno-navodilo-tomos-14-m-15-slc navodila-za-uporabo-in-vzdrzevanje-14tls-14tlc-apn4-apn4H navodila-za-uporabo-in-vzdrzevanje-tomos-colibri-14-vn navodila-za-uporabo-in-vzdrzevanje-motornega-kolesa-Colibri-15 brosura-tomos-1976 colibri-15-sport letak-colibri-15-14-touring letak-colibri-15-sl letak-metalia-commerce-tomos-1973 poster-tomos-90-electronic poster-tomos-sprint-electronic elektroshema-tomos-90-electronic-izvedba-s-suho-baterijo elektroshema-tomos-90-electronic-izvedba-z-akumulatorjem tomos-koper-moped-colibri-14V-reklama tomos-koledar-1971 katalog-nadomestnih-delov-tomos-15-sprint katalog-rezervnih-delov-tomos-colibri-14-vn katalog-nadomestnih-delov-tomos-14-m katalog-rezervnih-delov-tomos-st50; do
  line=$(grep "^$k " flip_index.txt); n=$(echo $line | awk '{print $2}'); u=$(echo $line | awk '{print $3}')
  ../../_scripts/flip_fetch.sh "$k" "$n" "$u"
done
