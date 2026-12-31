// One contact every six gait samples, numbered 1–20 by the walk clock.
// A dropped animation frame must not shift the weight to the opposite paw.
const stride=[1,.94,1.04,.97,.91,1.03,.96,1,.95,.92]
export function pawMix(step:number){
 const n=Math.min(19,Math.max(0,Math.floor(step)-1))
 const edge=Math.min(n,19-n)
 const fade=edge===0?.82:edge===1?.91:1
 return {level:(n%2===0?.23:.155)*stride[n>>1]*fade,pan:.32*(2*n/19-1)}
}
