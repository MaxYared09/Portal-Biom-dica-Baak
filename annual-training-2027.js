const annualTopics = [
  [
    [
      "Torre de artroscopia/endoscopia 4K BOJIN",
      "Instrumentistas quirúrgicos · Logística · Almacén"
    ],
    [
      "Torre de artroscopia/endoscopia 4K SHREK",
      "Instrumentistas quirúrgicos · Logística · Almacén"
    ],
    [
      "Equipo de radiofrecuencia ArthroCare",
      "Instrumentistas quirúrgicos · Logística · Almacén"
    ]
  ],
  [
    [
      "Radiofrecuencia ELLIQUENCE",
      "Instrumentistas quirúrgicos Columna"
    ],
    [
      "Bomba CONMED · Modelos 24K y 10K",
      "Instrumentistas quirúrgicos · Logística · Almacén"
    ]
  ],
  [
    [
      "Aspirador ultrasónico SONOPET",
      "Instrumentistas quirúrgicos Columna · Logística"
    ],
    [
      "Radiofrecuencia BONSS",
      "Instrumentistas quirúrgicos"
    ]
  ],
  [
    [
      "Lavado, inspección y almacenamiento de instrumental quirúrgico",
      "Instrumentistas quirúrgicos · Almacén · Logística"
    ],
    [
      "Equipos de pider Bojin · Uso, cuidados y esterilización",
      "Instrumentistas quirúrgicos · Almacén · Logística"
    ]
  ],
  [
    [
      "Esterilización de dispositivos médicos",
      "Logística · Almacén"
    ],
    [
      "Etiquetado de dispositivos médicos",
      "Logística · Almacén"
    ]
  ],
  [
    [
      "Cuidados en el almacenamiento y transporte de equipo médico",
      "Logística · Almacén"
    ]
  ]
];
const annualMonths = 'Enero Febrero Marzo Abril Mayo Junio Julio Agosto Septiembre Octubre Noviembre Diciembre'.split(' ');
const annualInstructor = 'José Manuel Cejudo Reyes y Max Yared Hernández Acosta';
const annualRoute = '#vista=training&plan=2027';
const annualGroupId = (month,topic,group) => 'plan2027-'+[month+1,topic+1,group].join('-');
function renderAnnualPlan(params) {
  const number = Number(params.get('mes'));
  const month = Number.isInteger(number) && number>=1 && number<=12 ? number-1 : 0;
  const sessions = annualTopics[month%6];
  const rows = new Map(collections.training.map(r=>[r.id,r]));
  const openTopic = Number(params.get('curso')||0);
  const cards = sessions.map(([name,area],topic)=>{
    let completed=0;
    const groups=[1,2].map(group=>{
      const id=annualGroupId(month,topic,group), r=rows.get(id);
      if(r?.status==='Realizada')completed++;
      const files=(r?.docs||[]).map(d=>`<p><button class="linkbtn" data-annual-file="${esc(d.id)}">${esc(d.label)} · ${esc(d.name)}</button></p>`).join('');
      return `<div class="cardbody"><h3>Grupo ${group}</h3>${moduleBadge(r?.status||'Programada')}<p>Fecha de impartición · ${r?.date?fmt(r.date):'Por registrar'}</p>${files}<button class="linkbtn" data-annual-edit="${id}">Registrar seguimiento</button></div>`;
    }).join('');
    return `<details class="card" data-topic="${topic+1}" ${openTopic===topic+1?'open':''}><summary class="cardbody" style="cursor:pointer"><strong>${esc(name)}</strong> · ${completed} de 2 grupos impartidos</summary><div class="cardbody"><b>Personal convocado</b> · ${esc(area)}<br><b>Instructores</b> · ${annualInstructor}<br><b>Duración planeada</b> · 2 horas</div><div class="twocol">${groups}</div></details>`;
  }).join('');
  $('#breadcrumb').textContent='Capacitaciones / Plan anual 2027';
  $('#content').innerHTML=`<a href="#vista=training">Volver a Capacitaciones</a>`+
    heading('INGENIERÍA BIOMÉDICA','Plan anual de capacitación 2027','12 temas · 24 programaciones · 2 grupos por curso','<a class="linkbtn" href="plan-biomedica-2027.xlsx" download>Descargar Excel original</a>')+
    `<div class="tools"><label>Calendario mensual <select id="annual-month">${annualMonths.map((m,i)=>`<option value="${i+1}" ${i===month?'selected':''}>${m}</option>`).join('')}</select></label></div><h2>${annualMonths[month]} 2027</h2><p>${sessions.length} capacitaciones programadas</p>${cards}<p>Incluir a Mesa de Control y al equipo Comercial en las capacitaciones.</p>`;
  $('#annual-month').onchange=e=>location.hash=annualRoute+'&mes='+e.target.value;
  for(const el of document.querySelectorAll('[data-topic]'))el.ontoggle=()=>{
    const current=document.querySelector('[data-topic][open]');
    if(current)history.replaceState(null,'',annualRoute+'&mes='+(month+1)+'&curso='+current.dataset.topic);
  };
}
document.addEventListener('click',async event=>{
  const button=event.target.closest('[data-annual-edit],[data-annual-file]');
  if(!button)return;
  try{
    PortalCloud.assertAdmin();
    if(PortalCloud.busy)return;
    if(button.dataset.annualFile){
      const file=await fileGet(button.dataset.annualFile);
      download(file.name,file,file.type);
      return;
    }
    const id=button.dataset.annualEdit;
    const [,m,t,g]=id.split('-');
    const [name,area]=annualTopics[(Number(m)-1)%6][Number(t)-1];
    const r=collections.training.find(record=>record.id===id);
    history.replaceState(null,'',annualRoute+'&mes='+m+'&curso='+t);
    const labels=['Lista de asistencia','Evaluación'];
    const uploads=labels.map((label,i)=>`<label>${label}<input type="file" name="doc${i}" accept=".pdf,.png,.jpg,.jpeg,.xlsx"></label>`).join('');
    modal(name+' · Grupo '+g,`<label>Fecha de impartición<input type="date" name="date" value="${esc(r?.date||'')}"></label><label><input type="checkbox" name="done" ${r?.status==='Realizada'?'checked':''}> Marcar como impartido</label>`+uploads+'<p class="muted">PDF, imagen o Excel · Hasta 20 MB por archivo.</p>',async f=>{
      const date=String(f.get('date')||''),done=f.has('done');
      if(done&&!date)throw Error('Indica la fecha en que se impartió la capacitación.');
      const files=labels.map((label,i)=>({label,file:f.get('doc'+i)})).filter(d=>d.file?.name);
      for(const {file} of files)if(!file.size||file.size>20*1024*1024||!/[.](pdf|png|jpe?g|xlsx)$/i.test(file.name))throw Error('Selecciona archivos PDF, PNG, JPG o XLSX de hasta 20 MB.');
      const docs=[...(r?.docs||[])];
      for(const {label,file} of files){
        const key=crypto.randomUUID();await filePut(key,file);
        docs.push({id:key,name:file.name,label,date:today()});
      }
      const record={id,name:name+' · Grupo '+g,owner:annualInstructor,area,department:'Plan anual 2027',location:'',date,status:done?'Realizada':'Programada',expected:0,attended:0,notes:[],docs,updated:today(),annualPlan:2027};
      persistCollection('training',r?collections.training.map(item=>item.id===id?record:item):[...collections.training,record]);
    });
  }catch(error){toast(error.message);}
});
