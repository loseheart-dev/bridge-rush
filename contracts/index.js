// ESM。所有 ID 均为字符串，所有时间及 dt 均为秒，指针 timeMs 除外。
// 业务模块只读调用期间的快照、事件、投影，跨帧保留数据需自行复制。
// 从 ../vendor/three/build/three.module.js 按需 import，共享同一 r160 实例。
export const STEP = 1 / 60;
export const SEED = 20261224;
export const LANES = Object.freeze([-0.5, 0.5]);
export const choose = id => ({ type: 'choose', id });
export const steer = x => ({ type: 'steer', x: Math.max(-1, Math.min(1, x)) });
export const restart = () => ({ type: 'restart' });

/**
 * core/index.js 导出 createBattle(seed: number) => Battle。只接受命令对象。
 * waiting 也 step，演示时 time=0，motionTime 递增供渲染动画使用。
 * 重开清空局内状态，保留单实例事件递增序号。胜负仅发一次 finish。
 * @typedef {{dispatch(command:Command):void, step(dt:number):void,
 *   snapshot():Snapshot, drainEvents():BattleEvent[]}} Battle
 * @typedef {{type:'choose',id:string}|{type:'steer',x:number}|{type:'restart'}} Command
 * @typedef {'pistol'|'smg'|'gatling'|'rocket'} Weapon
 * @typedef {'plus1'|'plus99'|'rescue'|'smg'|'rate'|'damage'|'gatling'|'rocket'|'toll'|'halve'|'drone'} Reward
 * @typedef {'bossKilled'|'breach'|'eliminated'|'gate'} Reason
 * @typedef {{x:number,z:number}} Position x∈[-1,1] 向右为正，z=0 防线，z=1 远端。
 * @typedef {Position & {id:string,kind:'normal'|'fast'|'boss',hp:number,maxHp:number}} Enemy
 * @typedef {Position & {id:string,kind:'gate'|'box',reward:Reward,group:string,
 *   hp:number,maxHp:number,expiresAt:number|null,loss:number}} Target
 * loss 为当前人数下的实际过门损失，人数减半时保留人数向下取整。红色路障到期按所在半边结算。
 * gate 不显示耐久，永久等待用 expiresAt=null。只列出当前可见门箱。
 * @typedef {Position & {id:string,kind:Weapon|'drone',fromX:number,fromZ:number,
 *   toX:number,toZ:number}} Projectile 单条弹体可代表一排齐射。
 * @typedef {{phase:'waiting'|'playing'|'won'|'lost',time:number,motionTime:number,
 *   player:Position & {count:number,weapon:Weapon,rateMultiplier:number,damageMultiplier:number,
 *   shield:boolean,drone:boolean},selectedId:string|null,enemies:Enemy[],boss:Enemy|null,
 *   projectiles:Projectile[],targets:Target[],kills:number,reason:Reason|null,
 *   firstWave:{time:number,kills:number,survivors:number}|null,
 *   lastGate:{time:number,reward:Reward,before:number,after:number,loss:number}|null}} Snapshot
 * enemies 只含普通、快速怪，boss 单列。selectedId 指向当前选中门箱，无则 null。
 * @typedef {{seq:number,time:number,type:'choose'|'reward'|'shot'|'hit'|'kill'|'explosion'|
 *   'shield'|'loss'|'expire'|'finish'|'restart'|'waveCleared',id?:string,x?:number,z?:number,
 *   kind?:Weapon|'drone'|'normal'|'fast'|'boss'|'box'|'gate',reward?:Reward,
 *   amount?:number,reason?:Reason,kills?:number,survivors?:number}} BattleEvent
 * seq 单实例严格递增。空间事件含 x,z；shot.kind 是枪种，hit/kill.kind 是受击类型，
 * reward 带 reward，loss.amount 为损失人数，finish 带 reason。两端消费同一批事件。
 *
 * 所有矩形均为视口逻辑像素，左上角原点，x 右 y 下。dpr 仅由壳层应用。
 * @typedef {{x:number,y:number,width:number,height:number}} Rect
 * @typedef {{scene:'feed'|'detail',width:number,height:number,dpr:number,
 *   safeArea:Rect,avoidAreas:Rect[]}} Viewport 已包含详情右侧 44pt 避让。
 * @typedef {Rect & {id:string,body?:Rect}} Projection body 为门体或补给物在画布上的投影。
 * world/index.js 导出 createWorld({renderer}) => World。自建场景/相机，每帧自行
 * renderer.render(scene,camera) 清屏画世界，壳层随后叠 HUD。不得调整 renderer 尺寸、
 * 销毁 renderer、另起循环或监听输入。projectTargets() 返回刚绘制的门箱标签矩形，
 * id 对应 snapshot.targets[].id。按安全区对称收拢，宽高至少 88*width/720，
 * 预留顶部 HUD 和底部入口。controls 同源绘制和命中，可为避让整体调整标签矩形。
 * @typedef {{resize(viewport:Viewport):void,render(snapshot:Snapshot,events:BattleEvent[],elapsed?:number):void,
 *   projectTargets():Projection[],dispose():void}} World
 *
 * controls/feed.js 导出 createFeedControls(options) => Controls，
 * controls/detail.js 导出 createDetailControls(options) => Controls。
 * @typedef {{ctx:CanvasRenderingContext2D,dispatch:(command:Command)=>void,
 *   enterDetail:()=>void}} ControlOptions
 * @typedef {{x:number,y:number,id:number,timeMs:number}} Point
 * @typedef {{resize(viewport:Viewport):void,onPointer(type:'down'|'move'|'up'|'cancel',p:Point):void,
 *   onWheel(p:Point,deltaX:number):boolean,cancel():void,
 *   render(snapshot:Snapshot,events:BattleEvent[],projections:Projection[]):boolean,
 *   dispose():void}} Controls
 * ctx 是已缩放至逻辑像素的透明离屏 2D 层。render 自行 clearRect 并绘制，改变返回 true，
 * 原样复用返回 false。首次、resize 和切页必须重画。cancel 取消在途手势，不撤回已发命令。
 * 场景和宿主监听、首屏 Ready、raf、纹理上传仅由壳层管理。示例见 contracts/samples.js。
 */
