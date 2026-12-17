# Copy selected page renders / leaflet scans into pages/ and references/ (PNG/JPG, downsized). python3 -I
import os, shutil
from PIL import Image
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
def P(*a): return os.path.join(R, *a)
def save(src, dst, maxw=1600, crop=None, gray=False):
    im = Image.open(P(src))
    if crop: im = im.crop(crop)
    im = im.convert('L' if gray else 'RGB')
    if im.width > maxw: im = im.resize((maxw, round(im.height*maxw/im.width)))
    if dst.endswith('.jpg'): im.save(P(dst), quality=88)
    else: im.save(P(dst), optimize=True)
os.makedirs(P('pages'), exist_ok=True); os.makedirs(P('references'), exist_ok=True)
# workshop manual (render page = manual page + 2)
wm = {3:'side_at_bt',4:'side_atx',5:'side_ntx',6:'power_versions_suspension',7:'dimensions_weights_brakes_tyres',
      8:'engine_gearbox_ratios',21:'cylinder_piston_classes',22:'crankshaft_smallend',24:'torques_tools',
      26:'magneto_plugs_lamps',28:'ignition_timing_points',30:'ignition_timing_breakerless',31:'ignition_timing_fig',
      36:'intake_carburettor_jets',38:'exhaust_types',41:'exhaust_drawings',40:'frame',42:'front_fork',44:'rear_shocks',
      46:'wheels_rims_pressures',48:'wheel_torques',50:'brakes',52:'tank_colours_bodywork',54:'chain_adjustment'}
for mp, slug in wm.items():
    save('raw/render/wm_ntx_atx/p-%02d.png' % (mp+2), 'pages/wm_at_bt_atx_ntx_p%02d_%s.png' % (mp, slug), gray=True)
for i in (3,4):
    save('raw/render/om_at50_atx/p-%02d.png' % i, 'pages/om_at50_atx50_en_p%02d.png' % i, gray=True)
leaf = [('raw/dlib/img/bt50_1985-000.jpg','pages/leaflet_bt50_1985_T-01-030-SH_p1.jpg'),
        ('raw/dlib/img/bt50_1985-001.jpg','pages/leaflet_bt50_1985_T-01-030-SH_p2_techdata.jpg'),
        ('raw/dlib/img/bt50s_atx50c_1988-000.jpg','pages/leaflet_bt50s_atx50c_1988_T-01-044-SL_p1.jpg'),
        ('raw/dlib/img/bt50s_atx50c_1988-001.jpg','pages/leaflet_bt50s_atx50c_1988_T-01-044-SL_p2_techdata.jpg'),
        ('raw/dlib/img/cross50junior_1973-000.jpg','pages/leaflet_cross50junior_1973_p1.jpg'),
        ('raw/dlib/img/cross50junior_1973-001.jpg','pages/leaflet_cross50junior_1973_p2_techdata.jpg')]
for i in (1,2,3,4): leaf.append(('raw/dlib/img/cross1978-%d.jpg'%i, 'pages/leaflet_cross50_junior_senior_1978_p%d.jpg'%i))
for i in (1,2,3,4,5,6,7): leaf.append(('raw/dlib/img/nl1989-%d.jpg'%i, 'pages/brochure_tomos_nl_1989_p%d.jpg'%i))
for i,s in ((4,'at50'),(5,'atx'),(6,'ntx')): leaf.append(('raw/dlib/img/nlhi-%d.png'%i, 'pages/brochure_tomos_nl_1989_p%d_%s_hires.jpg'%(i,s)))
for s,d in leaf: save(s, d, maxw=1800)
# catalogue cover / index pages
save('raw/render/pc_atx50c/p-02.png','pages/cat_atx50c_p02_model_index.png', gray=True)
save('raw/render/ctx_hi/p-01.png','pages/cat_ctx80_p01_cover.png', gray=True)
save('raw/render/bt_hi/p-01.png','pages/cat_bt50s_p01_cover.png', gray=True)
# references (calibration notes in MODELING-SHEET.md and references/index.json)
save('raw/dlib/img/cross50junior_1973-000.jpg','references/ref_cross50junior_1973_leaflet_right_side.jpg', maxw=2469, crop=(0,1800,2469,3100))
save('raw/web/commons/Tomos_BT_50_02.jpg','references/ref_bt50_commons_Shabicht_CC0_left_side.jpg', maxw=2000)
save('raw/web/commons/Tomos_BT50.jpg','references/ref_bt50s_commons_Shabicht_CC0_three_quarter.jpg', maxw=2000)
save('raw/web/commons/Bt50org.jpg','references/ref_bt50_commons_Nejc1971_CCBYSA4_brochure.jpg', maxw=2000)
save('raw/web/commons/Tomos_Cross_50_Junior.jpg','references/ref_cross50junior_commons_Shabicht_CC0.jpg', maxw=2000)
save('raw/web/commons/TOMOS_50_Cross_senior.jpg','references/ref_cross50senior_commons_Shabicht_CC0.jpg', maxw=2000)
save('raw/web/commons/Tomos_ATX_50.jpg','references/ref_atx50c_commons_Shabicht_CC0_blue.jpg', maxw=2000)
save('raw/web/commons/Tomos_CTX_80.jpg','references/ref_ctx80_commons_Motorista69_CCBYSA4.jpg', maxw=2000)
save('raw/web/commons/Tomos_CTX_80.webp','references/ref_ctx80_commons_Shabicht_CC0.jpg', maxw=2000)
save('raw/web/commons/Tomos_NTX_2.jpg','references/ref_ntx50_commons_Shabicht_CCBYSA4_army_green.jpg', maxw=2000)
for i,s in ((5,'at50_bt50'),(6,'atx50'),(7,'ntx50')):
    save('raw/render/wm_200/p-%02d.png'%i, 'references/ref_wm_p%02d_%s_factory_photos_200dpi.png'%(i-2,s), maxw=1645, gray=True)
save('raw/dlib/img/cross1978-2.jpg','references/ref_cross50_senior_1978_leaflet_p2.jpg', maxw=936)
save('raw/dlib/img/cross1978-3.jpg','references/ref_cross50_junior_1978_leaflet_p3.jpg', maxw=936)
print(len(os.listdir(P('pages'))), len(os.listdir(P('references'))))
