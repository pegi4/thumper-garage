"""Where things are. FOREST_DL: folder with the raw CC0 downloads (ph/, acg/) and our bakes (bake/). Results go to src/forest/assets."""
import os
DL=os.path.join(os.environ['FOREST_DL'],''); OUT=os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../src/forest/assets'))+os.sep
