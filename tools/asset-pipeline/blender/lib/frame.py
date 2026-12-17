"""App frame (+X fwd, +Y up, +Z right, m)  <->  Blender frame (+X fwd, +Y left, +Z up, m).

glTF export with export_yup=True maps Blender (x, y, z) -> glTF (x, z, -y), which is the app frame.
"""


def app_to_bl(p):
    x, y, z = p
    return (float(x), -float(z), float(y))


def bl_to_app(p):
    x, y, z = p
    return (float(x), float(z), -float(y))


app_vec_to_bl = app_to_bl
bl_vec_to_app = bl_to_app
