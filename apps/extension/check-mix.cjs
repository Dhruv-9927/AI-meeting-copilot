// Exercise the real mixer with two generated MediaStreams. No microphone or network.
const {chromium}=require('playwright'),ts=require('typescript'),fs=require('fs'),assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chromium',args:['--autoplay-policy=no-user-gesture-required','--mute-audio']})
 try{
 const page=await b.newPage()
 for(const f of ['audio-mixer','speakers']){
  const js=ts.transpile(fs.readFileSync('src/audio/'+f+'.ts','utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022})
  await page.addScriptTag({content:'(function(exports){'+js+'})(window)'})
 }
 const r=await page.evaluate(async()=>{
  const gen=new AudioContext(),ctx=new AudioContext(),streams=[],bins=[]
  const osc=[440,880].map(hz=>{
   const o=gen.createOscillator(),g=gen.createGain(),out=gen.createMediaStreamDestination()
   o.frequency.value=hz;g.gain.value=0;o.connect(g).connect(out);o.start()
   return {g,stream:out.stream}
  })
  Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async opts=>osc[opts.audio.mandatory?0:1].stream}})
  await gen.resume();const mixed=await mix('fixture',true,streams,ctx)
  const analyser=ctx.createAnalyser()
  analyser.fftSize=4096;analyser.smoothingTimeConstant=0
  ctx.createMediaStreamSource(mixed).connect(analyser)
  const rec=new MediaRecorder(mixed);rec.start(500);
  const start=performance.now()
  osc.forEach(x=>x.g.gain.value=0.12)
  for(;;){
    await new Promise(resolve=>setTimeout(resolve,100))
    const v=new Float32Array(analyser.frequencyBinCount);analyser.getFloatFrequencyData(v)
    if([440,880].every(f=>v[Math.round(f*4096/ctx.sampleRate)]>-45))break
    if(performance.now()-start>6000)throw Error('Audio source startup timed out')
  }
  console.log('Fixture startup ms',Math.round(performance.now()-start))
const timer=sample(ctx,streams,true,bins)
  const peaks=[]
  for(const mask of [1,2,3,0]){
    osc[0].g.gain.value=mask&2?0.12:0;osc[1].g.gain.value=mask&1?0.12:0
    await new Promise(resolve=>setTimeout(resolve,1200))
    const v=new Float32Array(analyser.frequencyBinCount);analyser.getFloatFrequencyData(v)
    peaks.push([440,880].map(f=>v[Math.round(f*4096/ctx.sampleRate)]>-45))
  }
  rec.stop();clearInterval(timer);await ctx.close();await gen.close()
  return {bins,peaks}
 })
 console.log(r)
 assert.deepEqual(r.peaks,[[false,true],[true,false],[true,true],[false,false]])
 for(const [i,mask] of [1,2,3,0].entries())assert(r.bins.slice(6*i+2,6*i+5).every(v=>v===mask))
 assert(r.bins.length>=22)
 console.log('PASS source attribution and mixed waveform')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
