# usage: python3 -I build_colours.py <bike_dir>
import json,sys,os
B=sys.argv[1]
PC=lambda cat,page:{'doc':cat,'pdf_page':page,'nature':'oem-manual','section':'FOREWORD 8 Applicable Colour Code / MODEL LABEL (4) Colouring Information'}
CLUB={'doc':'raw/fazer-hispania/codigo_de_colores_de_yamaha.pdf (owners club colour-code sheet)','nature':'secondary','url':'https://www.fazer-hispania.com'}
paints={
 'DPBML':('DARK PURPLISH BLUE METALLIC L','0865','Galaxy Blue','#1d2758',0.08),
 'DNBME':('DARK GRAYISH BLUE MET. E','0866','Blue Stone','#3e4756',0.10),
 'S3':('SILVER 3','0791','Silver Tech','#b4b7ba',0.06),
 'DNMB':('DARK GRAY METALLIC B','0853','Diamond Black','#26272a',0.08),
 'BS4':('BLUISH SILVER 4','0820','Silver Storm','#a8afb7',0.06),
 'DPBMC':('DEEP PURPLISH BLUE METALLIC C','0564','Yamaha Blue','#1e3a8c',0.10),
 'DRMK':('DEEP RED METALLIC K','0918','Lava Red','#8c1b1f',0.10),
 'SMX':('BLACK METALLIC X','0903','Midnight Black','#151618',0.06),
 'NBM4':('GRAYISH BLUE METALLIC 4','0969','Rock Slate','#55606c',0.10),
 'VOM2':('VIVID ORANGE METALLIC 2','0552','Orange Blaze','#d0551d',0.10),
 'LGB':('LOW GLOSS BLACK','0098',None,'#1b1b1c',0.05),
 'SL':('SILVER','0035',None,'#bfc1c3',0.06),
 'MBL2':('MAT BLACK 2','0582',None,'#1f1f20',0.05)}
pdfp={'DPBML':('PC 1D5VX-352S1 (5VX6 2005)',5),'DNMB':('PC 1D5VX-352S1 (5VX6 2005)',5),'BS4':('PC 1D5VX-352S1 (5VX6 2005)',5),'LGB':('PC 1D5VX-352S1',5),'SL':('PC 1D5VX-352S1',5),
 'DPBMC':('PC 1E4P5-352S1 (4P51/4P52 2006)',5),'DRMK':('PC 1E4P5-352S1 (4P51/4P52 2006)',5),'MBL2':('PC 1E4P5-352S1',5),
 'SMX':('PC FZ6-N 2004 1B31',5),'S3':('PC FZ6-N 2004 1B31',5),'NBM4':('PC FZ6-N 2006 1B39',5),'VOM2':('PC FZ6-N 2006 1B39',5),
 'DNBME':('CMSNL FZ6-S 2004 5VX1 England part remarks (FOR DPBML,DNBME) + club colour sheet',None)}
codes=[]
for ab,(name,code,mkt,hexv,tol) in paints.items():
    doc,pg=pdfp[ab]
    codes.append({'abbrev':ab,'officialName':name,'colourCode':code,'marketingName':mkt,
      'source':{'official':{'doc':doc,'pdf_page':pg,'nature':'oem-manual' if pg else 'dealer-fiche','quote':f'{ab}(*) {name} {code}' if pg else f'remark "{ab}"'},
                'marketing':CLUB if mkt else None},
      'verified':True if pg else None,
      'verification':'read in pdftotext of catalogue foreword colour table' + ('' if pg else '; official name/code only from club sheet (code 0866 DARK GRAYISH BLUE MET. E)'),
      'rgbHint':{'hex':hexv,'tag':'estimated','tol':f'+-{int(tol*100)}% per channel','basis':'visual estimate from factory press photos (raw/fazer-hispania-historico) and Commons photos; no published colour chip values; metallic/pearl flake not represented'}})
types=[
 {'model':'5VX1','name':'FZ6-S Fazer 2004 (EU)','types':{'(?)':'DPBML Galaxy Blue','(?) ':'DNBME Blue Stone','(?)  ':'S3 Silver Tech'},'note':'colour-type letters not available (no 5VX1 PDF catalogue obtained); colours from CMSNL 5VX1 part remarks (visors -P0 S3, -P1 DPBML, -P2 DNBME) and brochure 3MC-IMB07001-04E ("Silver Tech, Galaxy Blue, Blue Stone")','source':'CMSNL x_model45346 + brochure','verified':True},
 {'model':'5VX6','name':'FZ6-S Fazer 2005 (EU/UK)','types':{'A':'DPBML 0865 Galaxy Blue','B':'DNMB 0853 Diamond Black','C':'BS4 0820 Silver Storm'},'source':'PC 1D5VX-352S1 pdf p.6','verified':True},
 {'model':'5VX8/5VX9/5VXA','name':'FZ6 2005 USA/California/Canada','types':{'A':'DPBML 0865','B':'BS4 0820'},'source':'PC 1D5VX-100E1 pdf p.6','verified':True},
 {'model':'5VXB/5VXC','name':'FZ6-S Fazer 2006 EU/ZA (B), Australia (C)','types':{'A':'DNMB 0853','C':'BS4 0820'},'source':'PC 1E5VX-300E1 pdf p.6','verified':True},
 {'model':'5VXD','name':'FZ6-SS Fazer 2006 (England fiche)','types':{'-':'DRMK 0918 Lava Red; DPBMC 0564 Yamaha Blue'},'note':'from CMSNL 5VXD part remarks (fuel tank -05 DRMK, -X1 DPBMC; visors -P5 DRMK, -P6 DPBMC); 5VXD also uses MBL2 handle seat and LGB wheels','source':'CMSNL x_model45391','verified':True},
 {'model':'4P51','name':'FZ6-SA Fazer ABS 2006','types':{'A':'DNMB 0853','C':'BS4 0820'},'source':'PC 1E4P5-352S1 pdf p.6','verified':True},
 {'model':'4P52','name':'FZ6-SA Fazer ABS 2006 (second production code)','types':{'A':'DRMK 0918 Lava Red','B':'DPBMC 0564 Yamaha Blue'},'source':'PC 1E4P5-352S1 pdf p.6','verified':True},
 {'model':'5VXL','name':'FZ6-S Fazer 2007','types':{'A':'DNMB 0853','C':'BS4 0820'},'source':'PC 1F5VX-352S1 pdf p.5','verified':True},
 {'model':'4P53/4P54','name':'FZ6-SA Fazer ABS 2007','types':{'A':'DNMB 0853','C':'BS4 0820'},'source':'PC 1F4P5-352S1 pdf p.5','verified':True},
 {'model':'1B31','name':'FZ6-N 2004 (naked)','types':{'A':'SMX 0903 Midnight Black','B':'S3 0791 Silver Tech','C':'DRMK 0918 Lava Red'},'source':'PC FZ6-N 2004 1B31 pdf p.6','verified':True},
 {'model':'1B33','name':'FZ6-N 2005','types':{'A':'BS4 0820','B':'DRMK 0918'},'source':'PC FZ6-N 2005 1B33 pdf p.6','verified':True},
 {'model':'1B37','name':'FZ6-N 2006','types':{'A':'BS4 0820'},'source':'PC FZ6-N 2006 1B37 pdf p.6','verified':True},
 {'model':'1B39','name':'FZ6-N 2006 (second code)','types':{'A':'NBM4 0969 Rock Slate','B':'VOM2 0552 Orange Blaze'},'source':'PC FZ6-N 2006 1B39 pdf p.6','verified':True}]
types[0]['types']={'P0':'S3 0791 Silver Tech','P1':'DPBML 0865 Galaxy Blue','P2':'DNBME 0866 Blue Stone'}
types[0]['typesKeyedBy']='visor/handle-seat colour suffix (no colour-type letter available)'
target=[
 ('fuel tank comp. 5VX-Y2410-30','-02 DPBML / -06 DNMB / -07 BS4','body colour','CMSNL 5VX6 + PC 1D5VX-352S1'),
 ('side visors 1/2 5VX-2830C/D-00','-P1 DPBML / -P3 DNMB / -P4 BS4','body colour','PC 1D5VX-352S1 remarks UR DPBML/DNMB/BS4'),
 ('handle, seat (grab rail) 5VX-24773-00','-P1 DPBML / -P4 DNMB / -P5 BS4','body colour','PC 1D5VX-352S1 remarks'),
 ('upper cowl body 5VX-2835G','-00 for DPBML / -10 for DNMB,BS4','graphics/finish variant (not colour-suffixed)','PC remarks UR PARA DPBML / UR PARA DNMB,BS4'),
 ('inner panels 1/2 5VX-2836K/L','-00 DPBML / -10 DNMB,BS4','trim variant','PC remarks'),
 ('front fender 5VX-21511','-00 DPBML / -10 DNMB,BS4','variant (likely unpainted black/graphics); colour not stated','PC remarks'),
 ('side covers 1/2 5VX-21710/21720','-00 DPBML / -10 DNMB,BS4','variant','PC remarks'),
 ('emblem 1 5VX-21781','-01 DPBML / -20 DNMB,BS4','emblem','PC remarks'),
 ('cast wheels front 5SL-25168-00 / rear 5SL-25338-00','-35 SL silver (0035) for DPBML; -98 LGB low gloss black (0098) for DNMB,BS4','wheel colour','PC 1D5VX-352S1 remarks "SL PARA DPBML", "LGB PARA DNMB,BS4"'),
 ('handlebar upper holder 4H7-23441-01-35','SL silver 0035','component colour','PC remark SL'),
 ('frame / rear arm (swingarm)','no colour suffix in catalogue; appear as silver-grey aluminium in factory photos','observed','press photos raw/fazer-hispania-historico/*2005*'),
 ('engine cases / cylinder head','no colour suffix; appear silver-grey with black cylinder head cover details in photos','observed','press photos'),
 ('exhaust header pipes','brushed stainless-look; underseat muffler with chrome/satin twin outlet ends','observed','press photos + Commons rear photo'),
 ('seat','black','observed','press photos')]
out={'bike':'Yamaha FZ6-S Fazer S1 (2004-2007) incl. FZ6-SA ABS, FZ6-SS, FZ6 USA, FZ6-N','target':'2005 FZ6-S Fazer 5VX6 (colour types A/B/C)',
 'notes':['Official colour names/codes from the foreword colour tables of Yamaha parts catalogues (PDF, hosted by fazer-hispania club); marketing names (Galaxy Blue etc.) from the club colour sheet and 2004 brochure; hex values are estimates only.',
          'Yamaha colour suffix = last group of the part number, but the suffix->colour allocation is PER PART (e.g. 2005 visors -P3 DNMB / -P4 BS4, handle seat -P4 DNMB / -P5 BS4). Always use the catalogue remark.',
          'Note the 2005 wheel colour rule: Galaxy Blue bikes have SILVER wheels; Diamond Black and Silver Storm bikes have low-gloss BLACK wheels (2006+ all LGB).'],
 'colourCodes':codes,'colourTypesByModel':types,
 'partColours2005_5VX6':[{'part':a,'suffixes':b,'kind':c,'source':d,'tag':'oem-manual' if 'PC' in d or 'CMSNL' in d else 'estimated'} for a,b,c,d in target],
 'gaps':['no 5VX1 2004 PDF parts catalogue (colour-type letters for Galaxy Blue / Blue Stone / Silver Tech unknown)','no paint chip / RGB / Lab values published; hex are visual estimates','frame/engine finish not specified in catalogue','2007 Spanish "78 CV" restricted model colours only via press photos (black, silver)'],
 'verification':{'counts':{'paintCodes':len(codes),'modelColourTables':len(types)},'method':'colour tables read in pdftotext output of each catalogue foreword p.5-6; CMSNL remarks for 5VX1/5VXD'}}
json.dump(out,open(os.path.join(B,'colours.json'),'w'),indent=1,ensure_ascii=False)
print(len(codes),len(types))
