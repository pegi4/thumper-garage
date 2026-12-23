/** the meshes that belong to a part itself (not to parts mounted on it) */
export const ownMeshes = (part) => { const out = []; part.object.traverse((o) => { if (o.isMesh && o.userData.partId === part.id) out.push(o); }); return out; };
