// Standalone experiment. Uses the same two triangles per cell and the same
// per-triangle Float32 rounding as src/sim/terrain-normals.js.
use std::cell::RefCell;

thread_local! {
    static POS: RefCell<Vec<f32>> = const { RefCell::new(Vec::new()) };
    static OUT: RefCell<Vec<f32>> = const { RefCell::new(Vec::new()) };
}

#[no_mangle]
pub extern "C" fn reserve_grid(columns: usize, rows: usize) -> *mut f32 {
    assert!((2..=1024).contains(&columns) && (2..=1024).contains(&rows));
    let count = columns * rows * 3;
    OUT.with_borrow_mut(|out| out.resize(count, 0.));
    POS.with_borrow_mut(|pos| {
        pos.resize(count, 0.);
        pos.as_mut_ptr()
    })
}

#[inline(always)]
fn add_face(dst: &mut [f32], i: usize, j: usize, k: usize, a: [f64;3], b: [f64;3]) {
    let cross = [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
    for offset in [i,j,k] {
        for d in 0..3 {
            dst[offset+d] = (dst[offset+d] as f64 + cross[d]) as f32;
        }
    }
}

#[no_mangle]
pub extern "C" fn normals(columns: usize) -> *const f32 {
    POS.with_borrow(|pos| OUT.with_borrow_mut(|out| {
        assert!((2..=1024).contains(&columns));
        let stride = columns * 3;
        assert!(pos.len() >= stride * 2 && pos.len() % stride == 0);
        out.fill(0.);
        for row in (0..pos.len()-stride).step_by(stride) {
            for a in (row..row+stride-3).step_by(3) {
                let b = a+3;
                let c = a+stride;
                let d = c+3;
                let edge = |i:usize| std::array::from_fn(|q| pos[i+q] as f64 - pos[c+q] as f64);
                let bc = edge(b);
                add_face(out, a, c, b, bc, edge(a));
                add_face(out, b, c, d, edge(d), bc);
            }
        }
        for v in out.chunks_exact_mut(3) {
            let (x,y,z) = (v[0] as f64, v[1] as f64, v[2] as f64);
            let len = (x*x+y*y+z*z).sqrt();
            if len > 0. {
                let s = 1. / len;
                for t in v { *t = (*t as f64 * s) as f32; }
            }
        }
        out.as_ptr()
    }))
}
