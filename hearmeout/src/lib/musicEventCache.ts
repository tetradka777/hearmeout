// Event content isn't retained in a durable shared database. The bounded
// in-memory cache serves only fresh data and coalesces identical requests.
export class MusicEventCache {
  private entries=new Map<string,{data:unknown;expires:number;size:number}>();
  private running=new Map<string,Promise<unknown>>();
  private bytes=0;
  constructor(private readonly maxBytes=12*1024*1024,private readonly now=Date.now){}
  private remove(key:string){
    const value=this.entries.get(key);
    if(value){this.bytes-=value.size;this.entries.delete(key);}
  }
  async read<T>(key:string,ttlMs:number,load:()=>Promise<T>):Promise<T>{
    for(const [id,value] of this.entries)if(value.expires<=this.now())this.remove(id);
    const cached=this.entries.get(key);
    if(cached){
      this.entries.delete(key);this.entries.set(key,cached);return cached.data as T;
    }
    const pending=this.running.get(key);
    if(pending)return pending as Promise<T>;
    if(this.running.size>=64)throw new Error('event cache busy');
    const p=(async()=>{
      const data=await load();
      const size=2*(key.length+(JSON.stringify(data)?.length||0));
      if(size<=this.maxBytes){
        this.entries.set(key,{data,expires:this.now()+ttlMs,size});this.bytes+=size;
        while(this.bytes>this.maxBytes||this.entries.size>1000)this.remove(this.entries.keys().next().value!);
      }
      return data;
    })();
    this.running.set(key,p);
    try{return await p;}finally{this.running.delete(key);}
  }
}
