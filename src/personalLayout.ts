// Loading and drawing must agree on which side of the 72px atlas cutoff
// this device falls. Exclude the action column and dock in landscape.
export function personalLayout(w:number,h:number,large:boolean){
 const split=w>=550&&h<530
 const mapWidth=split?w-Math.max(324,Math.round(w*.49)):w
 const terrainHeight=split?h-48:h
 const side=split?Math.min(mapWidth*.34,(terrainHeight-15)/3.38)
   :Math.max(56,Math.min(w*.343,(h-(h<740?294:349)-(large?22:0))/3.61))
 return {split,mapWidth,terrainHeight,side}
}
