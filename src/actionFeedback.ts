// A gesture owns its visual depression. Only an accepted action owns sound.
// Camera travel and destination activations have their own dedicated events.
const sounds = {
  primary:'key-primary', secondary:'key-soft', back:'key-dismiss', close:'key-dismiss',
  cancel:'key-dismiss', inspect:'key-info', toggle:'key-toggle', mode:'key-mode',
  game:'key-card', carousel:'key-card', inventory:'key-card', equip:'key-clasp',
  collection:'key-info', plot:'key-plot', building:'key-info', shop:'key-info',
  review:'key-review', purchase:'key-review', confirm:'key-clasp', social:'key-social',
  // A purchase press means "request", never "owned". Receipt sounds come
  // from entitlement handling. Launch has a haptic plus the actual dive.
  launch:'departure', tab:undefined,
} as const

export type ActionFeedback=keyof typeof sounds
export function actionSound(action?:ActionFeedback,raised=false){
  return sounds[action??(raised?'primary':'secondary')]
}

// Warm the controls for the visible page. Native and direct media prime one
// take per family. Web Audio shares the small decoded clips between visits.
export function pageContacts(page:string):readonly string[]{
  switch(page.split('/')[0]){
    case 'Round':case 'RouteRound':return [sounds.secondary,sounds.primary]
    case 'Map':return ['key-info','key-plot','key-toggle','key-soft']
    case 'Play':return ['key-card','key-mode','key-social','key-info']
    case 'Hero':case 'Crew':return ['key-card','key-info','key-primary','key-soft']
    case 'Rooms':return ['key-card','key-dismiss','key-primary','key-soft']
    case 'StaffTrial':return ['key-toggle','key-soft','key-primary','key-dismiss']
    case 'Settings':return ['key-toggle','key-mode','key-dismiss']
    case 'PetalWardrobe':case 'Treasure':return ['key-card','key-mode','key-toggle','key-clasp']
    case 'Shop':case 'Dominion':return ['key-info','key-review','key-mode','key-dismiss']
    case 'GuessMine':return ['key-clasp','key-primary','key-catch','key-slip']
    case 'Results':return ['key-info','key-social','key-soft']
    case 'War':case 'Capital':return ['key-plot','key-info','key-primary']
    default:return []
  }
}
