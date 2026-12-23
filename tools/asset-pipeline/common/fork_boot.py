"""DR650SE rubber fork gaiter stroke in the OEM model and chassis sweep.

The lower 14 mm collar and its 6 mm transition ride the slider. The same
length at the top stays on the steering assembly. Between them we distribute
the axial travel uniformly over the pleats. This is a geometric envelope,
with cuff lengths derived from the current CAD, not a rubber stress model.
"""
import numpy as np


NAMES = frozenset(("fork_boot_l", "fork_boot_r"))
DEFAULT_CUFF = 0.020  # m


def compress(y, y0, y1, travel, cuff=DEFAULT_CUFF):
    """Signed extension or compression in metres along the leg axis."""
    y = np.asarray(y, dtype=np.float64)
    span = y1 - y0 - 2 * cuff
    if not np.isfinite(travel) or span <= 0 or travel >= span:
        raise ValueError("Invalid gaiter travel or collar spacing")
    weight = np.clip((y1 - cuff - y) / span, 0.0, 1.0)
    return y + travel * weight


def deform(vertices, steer_world, travel):
    """Move world-space vertices in mm along steer-local +Y, the slider axis."""
    axis = np.asarray(steer_world, dtype=float)[:3, 1]
    axis = axis / np.linalg.norm(axis)
    y = (vertices @ axis) / 1000.0
    moved = compress(y, y.min(), y.max(), travel)
    return vertices + ((moved - y) * 1000.0)[:, None] * axis
