// Velocity is a constant drift plus curl(psi). Analytically divergence-free.
export function cloudVelocity(x:number,y:number,t:number){
 const k=2*Math.PI,phase=t*.035
 return {x:.024+.006*k*Math.sin(k*x+phase)*Math.cos(k*y),y:-.006*k*Math.cos(k*x+phase)*Math.sin(k*y)}
}
