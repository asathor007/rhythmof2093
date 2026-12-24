// A fresh visit starts with the first supported preference. Switching is local
// to this performance; it never changes the language of the surrounding site.
export function preferred(languages) {
  for (const tag of languages) {
    const [base,...parts] = String(tag).trim().toLowerCase().split(/[-_]/)
    if (base === 'en') return 'en'
    if (base !== 'zh' && base !== 'yue') continue
    if (parts.includes('hans')) return 'zh-Hans'
    if (parts.includes('hant') || base==='yue' || parts.some(v=>['hk','tw','mo'].includes(v))) return 'zh-Hant'
    return 'zh-Hans'
  }
  return 'en'
}

export let lang = preferred(navigator.languages?.length ? navigator.languages : [navigator.language])
const phrases = new Map()
function register(hans,hant,en) {
  phrases.set(hans, {'zh-Hant':hant, en})
}
export function t(original) {
  return phrases.get(original)?.[lang] ?? original
}

// Simplified Chinese, traditional Chinese, English
register("稍等 · 2093 折纸茶屋","稍等 · 2093 摺紙茶屋","Wait · 2093 Origami Teahouse")
register("语言","語言","Language")
register("茶桌。按住茶盏，松手放下。可以触碰风铃和纸鹤。","茶桌。按住茶盞，鬆手放下。可以觸碰風鈴和紙鶴。","Tea table. Hold the cup, then release to set it down. Touch the wind chime or the paper crane.")
register("回到折纸茶屋","回到摺紙茶屋","Return to the Origami Teahouse")
register("回到最初","回到最初","Back to the beginning")
register("折纸茶屋","摺紙茶屋","Origami Teahouse")
register("两个年代同时看 · 空格","兩個年代同時看 · 空白鍵","See both years · Space")
register("叠影","疊影","Overlap")
register("收起","收起","Close")
register("收起叠影","收起疊影","Close the overlap")
register("收起叠影 · 空格","收起疊影 · 空白鍵","Close the overlap · Space")
register("看另一座城里与此呼应的景物","看另一座城裡與此呼應的景物","See its counterpart in the other city")
register("关闭声音","關閉聲音","Mute")
register("开启声音","開啟聲音","Unmute")
register("全屏","全螢幕","Full screen")
register("退出全屏","退出全螢幕","Exit full screen")
register("移动两个年代的分界","移動兩個年代的分界","Move the divider between the two years")
register("选择一处停留","選擇一處停留","Choose a place to linger")
register("点下方任一景物，或轻触全景中的光点。","點選下方任一景物，或輕觸全景中的光點。","Choose a place below or touch a point of light.")
register("到达后，点物件或它下方的动作。","抵達後，點選物件或它下方的動作。","Touch the object or the action beneath it.")
register("空心印记还有故事，实心印记可以重温。","空心印記還有故事，實心印記可以重溫。","Hollow diamonds mark untold stories. Filled ones can be revisited.")
register("叠影可拖动分界，也能分别触碰两边。","疊影時可拖曳分界，也能分別觸碰兩邊。","In Overlap, drag the divider or touch either side.")
register("右上角换年代，左上角回茶屋。","右上角換年代，左上角回茶屋。","Top right changes the year. Top left takes you back to tea.")
register("0 全景　1–4 换景　E 触碰　空格 叠影","0 全景　1–4 換景　E 觸碰　空白鍵 疊影","0 Vista · 1–4 Places · E Touch · Space Overlap")
register("放下茶盏，回到提问","放下茶盞，回到提問","Set down the cup and return to the question")
register("放下茶盏","放下茶盞","Set down the cup")
register("如何看这两座城","如何看這兩座城","How to explore the cities")
register("是否返回 2048","是否返回 2048","Return to 2048")
register("是","是","Yes")
register("否","否","No")
register("走入窗外的 2048","走入窗外的 2048","Step through the window into 2048")
register("触碰纸鹤","觸碰紙鶴","Touch the paper crane")
register("折纸","摺紙","Paper crane")
register("轻触风铃","輕觸風鈴","Touch the wind chime")
register("风铃","風鈴","Wind chime")
register("按住茶盏，靠近倒影","按住茶盞，靠近倒影","Hold the cup to draw closer")
register("走入窗外","走入窗外","Window")
register("走入杯中","走入杯中","Teacup")
register("温 茶","溫 茶","Warming the tea")
register("茶屋暂时未能打开。请检查网络后重试，或换用支持 WebGL 2 的浏览器。","茶屋暫時無法開啟。請檢查網路後再試，或改用支援 WebGL 2 的瀏覽器。","The teahouse couldn’t load. Check your connection and try again, or use a browser with WebGL 2.")
register("重新打开","重新開啟","Try again")
register("暂时无法开启声音","暫時無法開啟聲音","Sound is unavailable")
register("稍等","稍等","Wait")
register("你迟到了。\n或者说，你来早了四十五年。","你遲到了。\n或者說，你來早了四十五年。","You’re late.\nOr forty-five years early.")
register("折痕","摺痕","A Crease")
register("“这是折纸？”\n“我更喜欢叫它等待。”","「這是摺紙？」\n「我更喜歡叫它等待。」","“Is this origami?”\n“I like to call it waiting.”")
register("尾音","尾音","Aftertone")
register("风铃的音高偏了一点。\n你忽然松了一口气。","風鈴的音高偏了一點。\n你忽然鬆了一口氣。","The chime is a little out of tune.\nYou breathe a sigh of relief.")
register("倒影","倒影","Reflection")
register("这里的美，和那里的烂，\n哪一个才是倒影？","這裡的美，和那裡的爛，\n哪一個才是倒影？","The beauty here. The ruin there.\nWhich is the reflection?")
register("松手，放下茶盏","鬆手，放下茶盞","Release to set down the cup")
register("是否返回 2048？","是否返回 2048？","Return to 2048?")
register("回到茶桌","回到茶桌","Back to the tea table")
register("此窗口暂时无法全屏","此視窗暫時無法全螢幕顯示","Full screen is unavailable here")
register("显卡连接中断，正在等待恢复","顯示卡連線中斷，正在等待恢復","Graphics interrupted. Waiting to reconnect.")
register("已恢复","已恢復","Graphics restored")
register("云上花园","雲上花園","Sky Garden")
register("静默街","靜默街","Silent Street")
register("去看","去看","Visit ")
register("去往","前往","Go to")
register("两城叠影。拖动分界，或点下方切换景物。","兩城疊影。拖曳分界，或點選下方切換景物。","Two cities overlap. Drag the divider or choose a place below.")
register("，已触碰","，已觸碰",", touched")
register("，尚未触碰","，尚未觸碰",", untouched")
register("拖动分界，看同一刻的两座城","拖曳分界，看同一刻的兩座城","Drag the divider. Two cities, one moment.")
register("轻点光点，或选下方一处停留","輕觸光點，或選下方一處停留","Touch a light or choose a place below.")
register("你还记得四十五年后，\n哪一扇窗亮着灯。","你還記得四十五年後，\n哪一扇窗亮著燈。","You remember which window\nwill be lit forty-five years from now.")
register("右上角可开启声音","右上角可開啟聲音","Turn on sound at the top right.")
register("另一个年代还没准备好，请重试","另一個年代還沒準備好，請再試一次","The other year isn’t ready. Try again.")
register("暂时无法进入，请回茶屋重试","暫時無法進入，請回茶屋再試一次","Return to the teahouse and try again.")
register("母亲厨房","母親廚房","Mother’s Kitchen")
register("全景","全景","Vista")
register("雨","雨","Rain")
register("这边的雨落不到手心。那边的雨，穿过了伞。","這邊的雨落不到手心。那邊的雨，穿過了傘。","Here, rain never touches your palm.\nThere, it comes through the umbrella.")
register("余温","餘溫","Warmth")
register("座位从来都是暖的。灯要有人去点。","座位從來都是暖的。燈要有人去點。","The seat stays warm on its own.\nSomeone has to light the lamp.")
register("春天","春天","Spring")
register("一整座花园，和一口再也装不满的春天。","一整座花園，和一口再也裝不滿的春天。","A whole garden here.\nThere, not quite a breath of spring.")
register("远方","遠方","Beyond")
register("列车永远准时。那个人，还是没唱完。","列車永遠準時。那個人，還是沒唱完。","The trains are always on time.\nHe still hasn’t finished his song.")
register("晴雨","晴雨","Rain")
register("让雨落下","讓雨落下","Let it rain")
register("天上没有一朵雨云。","天上沒有一朵雨雲。","Not a rain cloud in the sky.")
register("停雨","停雨","Stop the rain")
register("雨一滴也没打湿衣裳。\n她伸手去接的时候，笑了。","雨一滴也沒打濕衣裳。\n她伸手去接的時候，笑了。","Not a drop wets her clothes.\nShe smiles as she reaches out to catch it.")
register("雨停了。花瓣上的水也一起消失了。","雨停了。花瓣上的水也一起消失了。","The rain stops. Even the drops on the petals vanish.")
register("长椅","長椅","Bench")
register("坐一会儿","坐一會兒","Sit awhile")
register("空了这么久，木头还是暖的。","空了這麼久，木頭還是暖的。","Empty so long, and the wood is still warm.")
register("起身","起身","Stand up")
register("这里的长椅，永远保持着\n上一个人刚刚离开的温度。","這裡的長椅，永遠保持著\n上一個人剛剛離開的溫度。","Each bench keeps the warmth\nof someone who’s just stood up.")
register("你站起来。座位还替你暖着。","你站起來。座位還替你暖著。","You stand. The seat stays warm for you.")
register("花树","花樹","Tree")
register("留住秋天","留住秋天","Keep autumn")
register("树影里，一片落叶也没有。","樹影裡，一片落葉也沒有。","Not one fallen leaf in the shade.")
register("让它复原","讓它復原","Turn it back")
register("你说想看一次秋天。\n每一片叶子，同时红了。","你說想看一次秋天。\n每一片葉子，同時紅了。","You ask for one glimpse of autumn.\nEvery leaf turns red at once.")
register("明天再来，它也可以是春天。","明天再來，它也可以是春天。","Come back tomorrow. It can be spring again.")
register("观景镜","觀景鏡","Scope")
register("望向远处","望向遠處","Look through")
register("这一班已经开走了。","這一班已經開走了。","That train has already left.")
register("离开目镜","離開目鏡","Step back")
register("列车一趟趟地来。\n从没有人错过最后一班。","列車一班班地來。\n從沒有人錯過最後一班。","Train after train.\nNo one ever misses the last one.")
register("你离开目镜。又一列车进站了。","你離開目鏡。又一列車進站了。","You step back. Another train pulls in.")
register("红伞","紅傘","Umbrella")
register("撑开红伞","撐開紅傘","Open umbrella")
register("雨一直下。没人来取这把伞。","雨一直下。沒人來取這把傘。","It keeps raining. No one comes for the red umbrella.")
register("收起红伞","收起紅傘","Fold umbrella")
register("伞沿有个小洞。\n你往旁边挪了半步。","傘緣有個小洞。\n你往旁邊挪了半步。","A tiny hole near the rim.\nYou take half a step to one side.")
register("那块干燥的地方，正在慢慢变小。","那塊乾燥的地方，正在慢慢變小。","The dry patch is slowly shrinking.")
register("旧灯","舊燈","Lamp")
register("接好电线","接好電線","Join the wires")
register("桌上有两只杯子。","桌上有兩個杯子。","Two cups on the table.")
register("松开接头","鬆開接頭","Disconnect")
register("一盏灯亮了。\n巷子另一头，有人把窗推开了一点。","一盞燈亮了。\n巷子另一頭，有人把窗推開了一點。","A lamp comes on. Down the alley,\nsomeone opens a window a crack.")
register("黑下来以后，你还记得那扇窗。","暗下來以後，你還記得那扇窗。","Even in the dark, you remember that window.")
register("旧罐","舊罐","Jar")
register("拧开旧罐","轉開罐蓋","Open the jar")
register("有人把一口空气留到了今天。","有人把一口空氣留到了今天。","Someone saved a breath of air for today.")
register("旋紧罐盖","旋緊罐蓋","Seal the jar")
register("标签上写着「母亲厨房」。\n你先想起的，竟是煳掉的葱。","標籤上寫著「母親廚房」。\n你先想起的，竟是燒焦的蔥。","The label reads “Mother’s Kitchen.”\nFirst, the smell of burnt scallions.")
register("里面还剩一点。","裡面還剩一點。","There’s a little left.")
register("收音机","收音機","Radio")
register("拨动旋钮","轉動旋鈕","Turn the dial")
register("刻度停在两个电台之间。","指針停在兩個電臺之間。","The dial rests between two stations.")
register("关掉收音机","關掉收音機","Switch off")
register("一个人哼到一半，忘了下一句。\n沙沙声里，他又从头开始。","一個人哼到一半，忘了下一句。\n沙沙聲裡，他又從頭開始。","A man hums, then loses the tune.\nIn the static, he starts again.")
register("关掉它，雨还在下。","關掉它，雨還在下。","You switch it off. It’s still raining.")

// Reuse the same DOM, camera, clock and audio graph. Capture static labels
// before the first translation so a later switch always uses the source key.
register("走入杯中的 2093","走入杯中的 2093","Step into the teacup and enter 2093")
const group=document.querySelector('#languages')
const buttons=[...group.querySelectorAll('button')]
const refresh=[]
const title=document.title
for (const el of document.querySelectorAll('#manual p,#put span,nav button,#objects span,#gate button,#loading,dialog p,dialog button')) {
  for (const node of el.childNodes) {
    if(node.nodeType!==Node.TEXT_NODE||!node.data.trim())continue
    const original=node.data.trim()
    refresh.push(()=>{node.data=t(original)})
  }
}
for(const el of document.querySelectorAll('[aria-label],[title]')){
  if(el.closest('#languages button'))continue
  for(const name of ['aria-label','title']){
    const key=el.getAttribute(name)
    if(key)refresh.push(()=>el.setAttribute(name,t(key)))
  }
}
function apply(){
  document.documentElement.lang=lang
  document.title=t(title)
  for(const b of buttons)b.setAttribute('aria-pressed',String(lang===b.lang))
  for(const update of refresh)update()
  document.querySelector('#home b').textContent=t('折纸茶屋')
  document.querySelector('#dual span').textContent=t('叠影')
}
for(const b of buttons)b.addEventListener('click',()=>{
  if(lang===b.lang)return
  lang=b.lang
  apply()
  document.dispatchEvent(new Event('tea-language'))
})
apply()
