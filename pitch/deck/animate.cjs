// Adds PowerPoint animation to the deck build_deck.cjs wrote (pptxgenjs cannot):
// - a Morph transition on every slide (PowerPoint 2019 / 365). Shapes named "!!…" (the photo and its shade) are matched slide to slide, so
//   a full-bleed photo glides into the next slide's panel. Older PowerPoint, Keynote and Google Slides get the fallback: a slow fade.
// - a slow Ken Burns zoom (Grow/Shrink to 106% over 18 s) on every picture whose name contains "kb", starting as the slide opens.
// - the shapes whose name starts with "anim" fade/rise in by themselves one after another (0.12 s apart), so the speaker never has to
//   click through builds. A slide that already has its own timing (the video slide) only gets the transition.
//   node deck/animate.cjs out/phaima-pitch.pptx
const fs = require('fs');
const JSZip = require('jszip');

const TRANSITION = '<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">'
  + '<mc:Choice xmlns:p159="http://schemas.microsoft.com/office/powerpoint/2015/09/main" xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" Requires="p159">'
  + '<p:transition spd="slow" p14:dur="1600"><p159:morph option="byObject"/></p:transition></mc:Choice>'
  + '<mc:Fallback><p:transition spd="slow"><p:fade/></p:transition></mc:Fallback></mc:AlternateContent>';

// one timing node that starts with the slide (delay ms) and holds its effect
const withSlide = (ids, delay, inner) => `<p:par><p:cTn id="${ids()}" fill="hold"><p:stCondLst><p:cond delay="${delay}"/></p:stCondLst><p:childTnLst>${inner}</p:childTnLst></p:cTn></p:par>`;

const kenBurns = (ids, spid) => withSlide(ids, 0,
  `<p:par><p:cTn id="${ids()}" presetID="6" presetClass="emph" presetSubtype="0" fill="hold" nodeType="withEffect"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>`
  + `<p:animScale><p:cBhvr><p:cTn id="${ids()}" dur="18000" fill="hold"/><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl></p:cBhvr><p:by x="106000" y="106000"/></p:animScale>`
  + `</p:childTnLst></p:cTn></p:par>`);

const riseIn = (ids, spid, k) => withSlide(ids, k * 120,
  `<p:par><p:cTn id="${ids()}" presetID="42" presetClass="entr" presetSubtype="0" fill="hold" grpId="0" nodeType="withEffect"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>`
  + `<p:set><p:cBhvr><p:cTn id="${ids()}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl><p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="visible"/></p:to></p:set>`
  + `<p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="${ids()}" dur="600"/><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl></p:cBhvr></p:animEffect>`
  + `<p:anim calcmode="lin" valueType="num"><p:cBhvr><p:cTn id="${ids()}" dur="600" fill="hold"/><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl><p:attrNameLst><p:attrName>ppt_y</p:attrName></p:attrNameLst></p:cBhvr><p:tavLst><p:tav tm="0"><p:val><p:strVal val="#ppt_y+0.03"/></p:val></p:tav><p:tav tm="100000"><p:val><p:strVal val="#ppt_y"/></p:val></p:tav></p:tavLst></p:anim>`
  + `</p:childTnLst></p:cTn></p:par>`);

const file = process.argv[2];
(async () => {
  const zip = await JSZip.loadAsync(fs.readFileSync(file));
  const slides = Object.keys(zip.files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f)).sort((a, b) => +a.match(/\d+/g).pop() - +b.match(/\d+/g).pop());
  const report = [];
  for (const f of slides) {
    let x = await zip.file(f).async('string');
    const ids = [...x.matchAll(/<p:cNvPr id="(\d+)" name="(anim[^"]*)"/g)].map((m) => m[1]);
    const kb = [...x.matchAll(/<p:cNvPr id="(\d+)" name="([^"]*kb[^"]*)"/g)].map((m) => m[1]);
    const gf = new Set([...x.matchAll(/<p:nvGraphicFramePr><p:cNvPr id="(\d+)"/g)].map((m) => m[1])); // charts build as one graphic, not as text
    let timing = '';
    if ((ids.length || kb.length) && !x.includes('<p:timing>')) {
      let next = 3; const nid = () => ++next;
      const pars = kb.map((spid) => kenBurns(nid, spid)).join('') + ids.map((spid, k) => riseIn(nid, spid, k)).join('');
      timing = `<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst><p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>`
        + `<p:par><p:cTn id="3" fill="hold"><p:stCondLst><p:cond delay="indefinite"/><p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond></p:stCondLst><p:childTnLst>${pars}</p:childTnLst></p:cTn></p:par>`
        + `</p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst><p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq></p:childTnLst></p:cTn></p:par></p:tnLst>`
        + (ids.length ? `<p:bldLst>${ids.map((s) => (gf.has(s) ? `<p:bldGraphic spid="${s}" grpId="0"><p:bldAsOne/></p:bldGraphic>` : `<p:bldP spid="${s}" grpId="0" animBg="1"/>`)).join('')}</p:bldLst>` : '')
        + `</p:timing>`;
    }
    x = x.replace(/<mc:AlternateContent[^>]*>\s*<mc:Choice[\s\S]*?<\/mc:AlternateContent>/, '').replace(/<p:transition[\s\S]*?<\/p:transition>/, '');
    if (x.includes('<p:timing>')) x = x.replace('<p:timing>', TRANSITION + '<p:timing>');
    else x = x.replace('</p:sld>', TRANSITION + timing + '</p:sld>');
    zip.file(f, x); report.push(`${f.split('/').pop()}: morph${kb.length && timing ? ' + ken burns' : ''}${ids.length && timing ? `, ${ids.length} entrances` : ''}`);
  }
  for (const [name, e] of Object.entries(zip.files)) if (e.dir) delete zip.files[name]; // folder entries break opening from cloud drives
  fs.writeFileSync(file, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
  console.log(report.join('\n'));
})();
