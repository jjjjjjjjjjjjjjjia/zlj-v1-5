import {operationGroups} from './operations.js';
const uri=id=>'nodes/user/'+id;
export function appendRecorded(rows,graph,groups,positions) {
 let changed=false;
 const locations=graph.snapshot();
 const byId=new Map(rows.map(v=>[v.versionId,v]));
 for(const version of rows.filter(v=>v.number)){
  const id='version-'+version.versionId, parent=byId.get(version.parentVersionId);
  if(!parent)continue;
  const parentUri=parent.number?uri('version-'+parent.versionId):'/';
  const title='V'+String(version.number).padStart(2,'0');
  function insert(key,parentKey,title,type,category,index){
   const keyUri=uri(key);if(graph.find(keyUri))return;
   const data=graph.insert({id:key,parent:parentKey,word:title,relation:'recorded',photoId:version.rootPhotoId},{type,name:category,words:[title]});
   if(!data)return;
   data._userPath=false;data._version=version;data._recorded=true;
   const pos=positions[keyUri]||locations[keyUri];
   const col=Math.max(350,innerWidth*.32),row=120+(version.number-1)*140;
   if(pos){positions[keyUri]=pos;}else{
    const target={x:Math.min(innerWidth-110,col+(index<0?0:160+index*125)),y:Math.min(innerHeight-135,row)+(index<0?0:30)};
    const occupied=Object.values({...locations,...positions});
    const candidates=[target];
    for(let y=95;y<innerHeight-75;y+=88)for(let x=innerWidth*.3;x<innerWidth-80;x+=120)candidates.push({x,y});
    candidates.sort((a,b)=>Math.hypot(a.x-target.x,a.y-target.y)-Math.hypot(b.x-target.x,b.y-target.y));
    positions[keyUri]=candidates.find(p=>occupied.every(o=>Math.abs(o.x-p.x)>124||Math.abs(o.y-p.y)>75))||target;
   }
   changed=true;
  }
  insert(id,parentUri,title,'artifact','Recorded version',-1);
  operationGroups(version.operations).forEach(({type,word},i)=>insert(id+'-'+word.replaceAll(' ','-'),uri(id),word,type,groups.find(g=>g.type===type)?.name||'',i));
 }
 return changed;
}
