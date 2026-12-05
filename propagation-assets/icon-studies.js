(() => {
  const icons = [
    ['home','Source Image',
      'M3 5h18v14H3z M3 16l5-5 4 4 3-3 6 5 M16 9h.01',
      'M2 4h20v16H2V4zm2 2v11l5-5 4 4 3-3 4 4V6H4zm12 2a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z',
      'M4 4h7m2 0h7v7m0 2v7h-7m-2 0H4v-7m0-2V4m3 12 4-4 3 3 3-3'],
    ['initiative','Visual Mutation',
      'M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
      'M1 12s4.4-7 11-7 11 7 11 7-4.4 7-11 7S1 12 1 12zm7 0a4 4 0 1 0 8 0 4 4 0 0 0-8 0z',
      'M3 17h5V7H3v10zm7-2h5V5h-5v10zm7 4h4v-8h-4v8z'],
    ['research','Spatial Reconfiguration',
      'M6 2v16h16 M2 6h16v16 M9 15l6-6',
      'M4 2h3v15h15v3H4V2zm-2 2h18v18h-3V7H2V4z',
      'M3 3h7v7H3z M14 14h7v7h-7z M14 3h7v7 M3 14v7h7 M8 16l8-8'],
    ['artifact','Temporal Traces',
      'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z M12 7v5l4 2',
      'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-1 4h2v5.5l4 2-1 1.8-5-2.5V6z',
      'M5 4h14M5 20h14 M7 4v3l5 5 5-5V4 M7 20v-3l5-5 5 5v3'],
    ['path','Emotional Intervention',
      'M12 20 4.5 13a4.4 4.4 0 0 1 6.4-6l1.1 1.2L13.1 7a4.4 4.4 0 0 1 6.4 6z',
      'M12 21 3.8 13.2A5.1 5.1 0 0 1 12 7.1a5.1 5.1 0 0 1 8.2 6.1L12 21z',
      'M2 12h5l2-5 4 10 2-5h7'],
    ['editing','Information Addition & Removal',
      'M3 5h18v14H3z M8 8v6m-3-3h6m3 4h5',
      'M2 4h20v16H2V4zm5 3v3H4v2h3v3h2v-3h3v-2H9V7H7zm7 7v2h6v-2h-6z',
      'M4 8h8m-4-4v8m5 4h7 M3 20h18'],
    ['context','Context Migration',
      'M3 7h15m-4-4 4 4-4 4 M21 17H6m4-4-4 4 4 4',
      'M2 5h13V2l7 5-7 5V9H2V5zm20 14H9v3l-7-5 7-5v3h13v4z',
      'M3 5h6v6H3z M15 13h6v6h-6z M12 8h6v3m-5 6H6v-3'],
  ];
  const sets = [['outline','01 · Outline'],['solid','02 · Solid'],['diagram','03 · Minimal line']];
  const partitionIcon = {
    version: 1,
    path: 'M2 2h20v20H2z M4 4h5.3v16H4z M10.7 10.7H20V20h-9.3z',
  };
  const selectedIcons = {
    home: { version: 1 },
    initiative: { version: 1 },
    research: partitionIcon,
    artifact: { version: 2 },
    path: { version: 2 },
    editing: { version: 1 },
    context: { version: 2, path: 'M12 8h6v3 M13 17H6v-3', filled: 'M2 4h8v8H2z M14 12h8v8h-8z' },
  };

  const spatialOptions = [
    { id:'crop', name:'A · Crop frame', path:'M7 2v15h15 M2 7h15v15' },
    { id:'perspective', name:'B · Perspective plane', path:'M3 18 7 5h14l-4 13z M5 12h14 M14 5l-4 13' },
    { id:'partition', name:'C · Spatial partition', ...partitionIcon }
  ];

  function art([id,,...paths], index, spatial) {
    const choice = id==='research' && spatial ? {version:spatial.version ?? 2,path:spatial.path} : index === sets.length ? selectedIcons[id] : { version: index };
    const path = choice.path || paths[choice.version];
    const stroke = index === sets.length ? '2.2' : '1.65';
    const paint = choice.version === 1
      ? 'fill="#fff" fill-rule="evenodd"'
      : 'fill="none" stroke="#fff" stroke-width="'+stroke+'" stroke-linejoin="round" stroke-linecap="round"';
    const filled = choice.filled ? '<path fill="#fff" d="'+choice.filled+'"/>' : '';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true"><path '+paint+' d="'+path+'"/>'+filled+'</svg>';
  }

  if (document.body.classList.contains('archive-graph')) {
    const params = new URLSearchParams(location.search);
    const option = params.get('icons');
    const spatial = spatialOptions.find(option=>option.id===params.get('spatial'));
    const preview = sets.findIndex(([id])=>id===option);
    const selected = preview < 0 ? sets.length : preview;
    const style = document.createElement('style');
    style.textContent = icons.map(icon => {
      const [id] = icon;
      const node = id === 'home' ? '.home-node' : '.node-type-'+id;
      const url = 'url("data:image/svg+xml,'+encodeURIComponent(art(icon, selected, spatial))+'")';
      return '.archive-graph '+node+' .node-inner,.archive-graph .tab-icon.icon-'+id+
        '{background:'+url+' center / contain no-repeat !important;filter:none !important;opacity:1 !important}';
    }).join('\n')+'\n.archive-graph .node .node-inner{width:24px;height:24px;background-color:var(--graph-bg,#151515) !important}.archive-graph .home-node .node-inner::before{display:none}.archive-graph .tab-icon{width:16px;height:16px}';
    document.head.append(style);
  }
  const spatialStudies=document.querySelector('[data-spatial-studies]');
  if (spatialStudies) {
    const comparedIcons=icons.filter(([id])=>id==='research'||id==='context');
    for (const option of spatialOptions) {
      const card=document.createElement('section');
      const heading=document.createElement('h2');
      heading.textContent=option.name;
      const examples=document.createElement('ul');
      for(const icon of comparedIcons) {
        const row=document.createElement('li');
        row.insertAdjacentHTML('afterbegin',art(icon,sets.length,option));
        const label=document.createElement('span');
        label.textContent=icon[1];
        row.append(label);
        examples.append(row);
      }
      const link=document.createElement('a');
      link.href='index-of-class.html?spatial='+option.id;
      link.textContent='Preview on the map';
      card.append(heading,examples,link);
      spatialStudies.append(card);
    }
  }
  const studies = document.querySelector('main[data-icon-studies]');
  if (!studies) return;
  const options = [...sets, ['', 'Selected · Solid and line']];
  for (const index of [sets.length, 0, 1, 2]) {
    const [id,name] = options[index];
    const card=document.createElement('section');
    if (index === sets.length) card.className='selected-icon-study';
    const heading=document.createElement('h2');heading.textContent=name;card.append(heading);
    const list=document.createElement('ul');
    for(const icon of icons) {
      const [,label] = icon;
      const row=document.createElement('li');row.insertAdjacentHTML('afterbegin',art(icon,index));
      const text=document.createElement('span');text.textContent=label;row.append(text);list.append(row);
    }
    const link=document.createElement('a');link.href=id?'index-of-class.html?icons='+id:'index-of-class.html';link.textContent=id?'Preview on the map':'Open the map';
    card.append(list,link);studies.append(card);
  }
})();
