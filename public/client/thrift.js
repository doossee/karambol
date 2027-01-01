// three.js tells a shader the light, the shadows and the view anew for every thing it draws, hundreds of times a picture, though few of these
// numbers have changed. Each call costs a phone more than the comparison: a shader keeps what it was told, so the same lists are not told again.
const LISTS = ['uniform1fv', 'uniform2fv', 'uniform3fv', 'uniform4fv'], MATRICES = ['uniformMatrix3fv', 'uniformMatrix4fv'];
const told = Symbol('told');

// True when the place in the shader has these numbers already; otherwise they are noted.
function same(at, v) {
  const n = v.length, was = at[told];
  if (was?.length !== n) {
    at[told] = Float64Array.from(v);
    return false;
  }
  let i = 0;
  while (i < n && was[i] === v[i])
    i++;
  if (i === n)
    return true;
  for (; i < n; i++)
    was[i] = v[i];
  return false;
}

export function thrifty(gl) {
  for (const k of LISTS) {
    const tell = gl[k];
    gl[k] = (at, v) => at && !same(at, v) && tell.call(gl, at, v);
  }
  for (const k of MATRICES) {
    const tell = gl[k];
    gl[k] = (at, turned, v) => at && !same(at, v) && tell.call(gl, at, turned, v);
  }
}
