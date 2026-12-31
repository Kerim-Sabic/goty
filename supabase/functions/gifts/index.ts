// Intentionally closed on every hosted environment. The local host is the
// sole test adapter. No body, JWT, purchase or store history is read here.
Deno.serve(()=>Response.json({ok:false,error:'gifts_unavailable'},{
 status:403,headers:{'Cache-Control':'no-store'}
}))
