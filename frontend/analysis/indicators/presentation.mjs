import {FORMULAS} from './calculator.mjs';

export const COPY=Object.freeze({
  ro:{names:{clarity:'Claritate',continuity:'Continuitate',listening:'Ascultare',expression:'Exprimare',repair:'Clarificare',reflection:'Reflecție',reciprocity:'Reciprocitate',rhythm:'Ritm'},
    incomplete:(a,n)=>`Analiză incompletă: ${a} din ${n} rezultate disponibile.`,
    unavailable:'Datele structurale nu sunt disponibile.',semanticUnavailable:'Rezultatul semantic nu este disponibil.',notValidated:'Indicator semantic încă nevalidat.',noEvidence:'Nu avem dovezi suficiente pentru o concluzie.',
    insufficient:'Prea puține observații pentru un procent.',oneSupport:'O observație favorabilă.',
    counts:(s,n,expr)=>expr?`Poziție proprie identificată în ${s} din ${n} contribuții evaluabile.`:`${s} din ${n} situații evaluate`,
    turns:(own,total)=>`${own} din ${total} ture`,sent:(count,label)=>`${label} ${count===1?'mesaj trimis':'mesaje trimise'}.`,
    oneSpeaker:'Un singur participant a avut ture observabile.',
    intervals:n=>`${n} ${n===1?'interval comparabil':'intervale comparabile'}.`,fewIntervals:'Prea puține intervale pentru afișarea medianei.',
    median:'Timp median între ture',adjusted:'ajustat',adjustedIndicator:'Indicator ajustat',raw:'Frecvență observată',participation:'Ponderea turelor',
    coverage:(v,n)=>`${v} din ${n} situații eligibile verificate prin reguli.`,
    limited:'Prea puține situații eligibile au putut fi verificate pentru a afișa un procent.'},
  en:{names:{clarity:'Clarity',continuity:'Continuity',listening:'Listening',expression:'Expression',repair:'Clarification',reflection:'Reflection',reciprocity:'Reciprocity',rhythm:'Rhythm'},
    incomplete:(a,n)=>`Analysis incomplete: ${a} of ${n} results available.`,
    unavailable:'Structural data is unavailable.',semanticUnavailable:'The semantic result is unavailable.',notValidated:'Semantic indicator is not validated yet.',noEvidence:'There is not enough evidence to draw a conclusion.',
    insufficient:'Too few observations to show a percentage.',oneSupport:'One favorable observation.',
    counts:(s,n,expr)=>expr?`A personal position was identified in ${s} of ${n} evaluable contributions.`:`${s} of ${n} evaluated situations`,
    turns:(own,total)=>`${own} of ${total} turns`,sent:(count,label)=>`${label} ${count===1?'message':'messages'} sent.`,
    oneSpeaker:'Only one participant had observable turns.',
    intervals:n=>`${n} comparable ${n===1?'interval':'intervals'}.`,fewIntervals:'Too few intervals to show a median.',
    median:'Median time between turns',adjusted:'adjusted',adjustedIndicator:'Adjusted indicator',raw:'Observed frequency',participation:'Share of turns',
    coverage:(v,n)=>`${v} of ${n} eligible situations verified by rules.`,
    limited:'Too few eligible situations could be verified to show a percentage.'},
});
const formatting=lang=>new Intl.NumberFormat(lang==='en'?'en-US':'ro-RO',{maximumFractionDigits:1});
export function presentIndicator(row,lang='ro',formula='laplace'){
  if(!FORMULAS.includes(formula))throw new TypeError('invalid-display-formula');
  const copy=COPY[lang]??COPY.ro,f=formatting(lang),{center,status}=row;
  const result={name:copy.names[center],status,bar:null,label:null,description:null,note:null,ariaLabel:null};
  if(status==='incomplete')result.description=copy.incomplete(row.available,row.planned);
  else if(status==='not-validated')result.description=copy.notValidated;
  else if(status==='unavailable')result.description=['rhythm','reciprocity'].includes(center)?copy.unavailable:copy.semanticUnavailable;
  else if(status==='no-evidence')result.description=copy.noEvidence;
  else if(center==='rhythm'){
    result.description=copy.intervals(row.samples);
    if(status==='visible')result.label=`${copy.median}: ${f.format(row.value)} s`;
    else result.note=copy.fewIntervals;
  }else if(center==='reciprocity'){
    const turns=copy.turns(f.format(row.ownTurns),f.format(row.totalTurns));
    const sent=copy.sent(row.messages,f.format(row.messages));
    result.description=`${turns} · ${sent}`;
    if(status==='visible'){
      result.bar=row.value;result.label=`${f.format(row.value)}% · ${turns}`;result.description=sent;
      result.ariaLabel=`${result.name} — ${copy.participation}`;
    }else result.note=copy.oneSpeaker;
  }else if(status==='insufficient'){
    if(row.denominator===1&&row.counts.support===1)result.note=copy.oneSupport;
    result.description=copy.insufficient;
  }else{
    const expression=center==='expression',adjusted=!expression&&formula!=='raw';
    const value=row.values[expression?'raw':formula];
    result.bar=value;result.label=`${f.format(value)}%${adjusted?' '+copy.adjusted:''}`;
    result.description=copy.counts(row.counts.support,row.denominator,expression);
    result.ariaLabel=`${result.name} — ${adjusted?copy.adjustedIndicator:copy.raw}`;
  }
  if(row.productCoverage?.eligible){
    result.note=[result.note,copy.coverage(f.format(row.productCoverage.verified),f.format(row.productCoverage.eligible))].filter(Boolean).join(' ');
    if(row.productCoverage.limited)result.description=copy.limited;
  }
  return result;
}

// The user view uses only projected numbers and fixed copies, never source prose.
export function mountIndicators(root,result,{lang='ro'}={}){
  const doc=root.ownerDocument;
  const make=(tag,content)=>{const n=doc.createElement(tag);if(content!==null)n.textContent=content;return n;};
  const cards=Object.values(result.centers).map(row=>{
    const view=presentIndicator(row,lang),article=make('article',null);
    article.dataset.center=row.center;article.dataset.status=row.status;
    article.id='indicator-card-'+row.center;article.tabIndex=-1;
    article.append(make('h2',view.name));
    if(view.label!==null)article.append(make('strong',view.label));
    if(view.bar!==null){
      const meter=make('meter',null);meter.min=0;meter.max=100;meter.value=view.bar;
      meter.setAttribute('aria-label',view.ariaLabel);meter.setAttribute('aria-valuetext',`${view.label} · ${view.description}`);
      article.append(meter);
    }
    if(view.note)article.append(make('p',view.note));
    article.append(make('p',view.description));return article;
  });
  root.replaceChildren(...cards);
}
