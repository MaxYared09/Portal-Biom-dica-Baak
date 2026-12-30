// Service-order PDFs use the approved header and the private signature block.
const serviceStages = ['Antes', 'Durante', 'Después'];
async function servicePhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 1300 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1,Math.round(image.width * scale));
    canvas.height = Math.max(1,Math.round(image.height * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    return canvas.toDataURL('image/jpeg',0.84);
  } finally { URL.revokeObjectURL(url); }
}
async function buildServicePDF(fields, photos, signature, header) {
  const {PDFDocument,StandardFonts,rgb} = PDFLib;
  const pdf = await PDFDocument.create();
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const banner = await pdf.embedPng(header);
  const ink = await pdf.embedPng(signature);
  const navy = rgb(0.02,0.12,0.32), white = rgb(1,1,1);
  let page,y;
  function newPage(){
    page=pdf.addPage([612,792]);
    page.drawImage(banner,{x:36,y:706,width:540,height:50});
    y=690;
  }
  function lines(value,width,font,size){
    const result=[];
    for(const paragraph of String(value||'—').split(/\r?\n/)){
      let line='';
      for(const word of paragraph.trim().split(/\s+/)){
        if(line && font.widthOfTextAtSize(line+' '+word,size)>width){result.push(line);line='';}
        if(line)line+=' ';
        for(const char of word){
          if(line && font.widthOfTextAtSize(line+char,size)>width){result.push(line);line='';}
          line+=char;
        }
      }
      result.push(line);
    }
    return result;
  }
  function row(labels,values,widths){
    const blocks=values.map((v,i)=>lines(v,widths[i]-12,normal,10));
    let remaining=Math.max(...blocks.map(b=>b.length)),offset=0;
    while(remaining){
      if(y<90)newPage();
      const count=Math.min(remaining,Math.floor((y-60)/14));
      const height=count*14+8;
      let x=36;
      widths.forEach((w,i)=>{
        page.drawRectangle({x,y:y-18,width:w,height:18,color:navy});
        page.drawText(labels[i],{x:x+5,y:y-13,size:10,font:bold,color:white});
        page.drawRectangle({x,y:y-18-height,width:w,height,color:white,borderColor:rgb(0,0,0),borderWidth:0.6});
        blocks[i].slice(offset,offset+count).forEach((s,j)=>page.drawText(s,{x:x+5,y:y-33-j*14,size:10,font:normal}));
        x+=w;
      });
      y-=height+23;remaining-=count;offset+=count;
    }
  }
  newPage();
  row(['Equipo','Marca','S/N','Fecha','Folio'],[fields.equipment,fields.brand,fields.serial,fields.date.split('-').reverse().join('/'),fields.folio],[142,100,110,80,108]);
  for(const [label,key] of [['Tipo de servicio','kind'],['Motivo del reporte','reason'],['Descripción del servicio y acciones realizadas','actions']]) row([label],[fields[key]],[540]);
  row(['Herramienta utilizada','Insumos y/o refacciones'],[fields.tools,fields.parts],[270,270]);
  row(['Observaciones'],[fields.notes],[540]);
  newPage();
  for(let i=0;i<serviceStages.length;i++){
    page.drawRectangle({x:36,y:y-18,width:540,height:18,color:navy});
    page.drawText('Evidencias fotográficas · '+serviceStages[i],{x:42,y:y-13,size:10,font:bold,color:white});
    for(let j=0;j<2;j++){
      const pic=await pdf.embedJpg(photos[2*i+j]);
      const box=pic.scaleToFit(259,133),x=36+270*j;
      page.drawRectangle({x,y:y-160,width:270,height:142,color:white,borderColor:rgb(0,0,0),borderWidth:0.5});
      page.drawImage(pic,{x:x+(270-box.width)/2,y:y-160+(142-box.height)/2,...box});
    }
    y-=166;
  }
  const inkBox=ink.scaleToFit(540,138);
  page.drawImage(ink,{x:36+(540-inkBox.width)/2,y:y-inkBox.height-8,...inkBox});
  pdf.setTitle('Orden de servicio '+fields.folio);
  return new Blob([await pdf.save()],{type:'application/pdf'});
}
function openServiceWriter(asset){
  PortalCloud.assertAdmin();
  const dialog=document.createElement('dialog');
  dialog.style.cssText='width:min(940px,96vw);max-height:92vh;overflow:auto';
  const field=(label,key,type='text')=>`<label>${label}<input name="${key}" type="${type}" required></label>`;
  const note=(label,key,required=false)=>`<label>${label}<textarea name="${key}" rows="2" ${required?'required':''}></textarea></label>`;
  const options=data.map(a=>`<option value="${esc(a.id)}">${esc([a.id,a.name,a.serial].filter(Boolean).join(' · '))}</option>`).join('');
  dialog.innerHTML=`<form><div class="modalhead"><h2>Nueva orden de servicio</h2><button type="button" data-exit>Cerrar</button></div><section data-editor><label>Activo<select name="asset" required><option value="">Selecciona el equipo</option>${options}</select></label><div class="form-columns">${field('Equipo','equipment')}${field('Marca','brand')}${field('Número de serie','serial')}${field('Fecha del servicio','date','date')}${field('Folio','folio')}<label>Tipo de servicio<input name="kind" required list="baak-service-kinds"><datalist id="baak-service-kinds"><option>Preventivo</option><option>Correctivo</option><option>Alta de dispositivo médico nuevo</option></datalist></label></div>${note('Motivo del reporte','reason',true)}${note('Descripción del servicio y acciones realizadas','actions',true)}${note('Herramienta utilizada','tools')}${note('Insumos y/o refacciones','parts')}${note('Observaciones','notes')}${serviceStages.map((s,i)=>`<fieldset><legend>${s}</legend><div class="form-columns">${[1,2].map((n,j)=>`<label>Foto ${n}<input type="file" name="photo${2*i+j}" accept="image/jpeg,image/png,image/webp" required></label>`).join('')}</div></fieldset>`).join('')}<button class="primary" type="submit">Previsualizar PDF</button></section><section data-review hidden><iframe title="Orden de servicio en PDF" style="width:100%;height:62vh"></iframe><p><a data-open target="_blank" rel="noopener">Abrir PDF en otra pestaña</a></p><button type="button" data-edit>Volver a editar</button> <button type="button" class="primary" data-confirm>Generar y guardar en expediente</button></section><p role="alert"></p></form>`;
  document.body.append(dialog);
  const el=s=>dialog.querySelector(s),form=el('form'),f=form.elements,msg=el('[role=alert]');
  let url='',pdf,meta,assetId,working=false;
  function fill(){
    const a=data.find(v=>v.id===f.asset.value);
    f.equipment.value=a?.name||'';f.brand.value=a?.brand||'';f.serial.value=a?.serial||'';
  }
  f.asset.onchange=fill;
  if(asset){f.asset.value=asset.id;fill();}
  f.date.value=today(); f.kind.value='Preventivo';
  function busy(value){working=value;for(const b of dialog.querySelectorAll('button'))b.disabled=value;el('[data-editor]').inert=value;}
  function release(){if(url)URL.revokeObjectURL(url);url='';pdf=null;}
  el('[data-exit]').onclick=()=>dialog.close();
  dialog.oncancel=e=>{if(working)e.preventDefault();};
  dialog.onclose=()=>{release();dialog.remove();};
  el('[data-edit]').onclick=()=>{el('iframe').removeAttribute('src');el('[data-open]').removeAttribute('href');release();el('[data-review]').hidden=true;el('[data-editor]').hidden=false;msg.textContent='';};
  form.onsubmit=async event=>{
    event.preventDefault();if(working||!el('[data-review]').hidden)return;
    const values=Object.fromEntries(new FormData(form));
    busy(true);msg.textContent='Preparando PDF…';
    try{
      PortalCloud.assertAdmin();
      if(!window.PDFLib)throw Error('No se cargó el generador de PDF. Actualiza la página.');
      const photos=[];
      for(let i=0;i<6;i++){
        try{photos.push(await servicePhoto(values['photo'+i]));}
        catch{throw Error(serviceStages[Math.floor(i/2)]+', foto '+(1+i%2)+': selecciona una imagen JPG, PNG o WebP válida.');}
      }
      const header=await fileGet('baak-template-service-header-v1');
      const signature=await fileGet('baak-template-service-signatures-v1');
      pdf=await buildServicePDF(values,photos,await signature.arrayBuffer(),await header.arrayBuffer());
      assetId=values.asset;
      meta={id:crypto.randomUUID(),name:'Orden '+values.folio.trim()+'.pdf',reference:values.folio.trim(),serviceDate:values.date,maintenanceType:values.kind.trim(),type:'Orden de servicio'};
      url=URL.createObjectURL(pdf);el('iframe').src=url;el('[data-open]').href=url;
      el('[data-editor]').hidden=true;el('[data-review]').hidden=false;msg.textContent='';
    }catch(e){msg.textContent=e.message;}finally{busy(false);}
  };
  el('[data-confirm]').onclick=async()=>{
    if(working||!pdf)return;busy(true);msg.textContent='Guardando la orden…';
    try{
      await PortalCloud.saveServiceOrder(assetId,meta,pdf);
      dialog.close();tab='history';serviceType=['Preventivo','Correctivo'].includes(meta.maintenanceType)?meta.maintenanceType:'Otros';
      location.hash='vista=maintenance&equipo='+encodeURIComponent(assetId);
      await PortalCloud.refresh();render();toast('Orden guardada en el expediente');
    }catch(e){msg.textContent=e.message;}finally{busy(false);}
  };
  dialog.showModal();
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-write-service]');
  if(!b)return;
  try{openServiceWriter(data.find(a=>a.id===b.dataset.writeService));}catch(error){toast(error.message);}
});
