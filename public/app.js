const config = window.NNC_CONFIG || {};
const $ = id => document.getElementById(id);
const isConfigured = Boolean(config.SUPABASE_URL && config.SUPABASE_ANON_KEY && !config.SUPABASE_URL.includes('YOUR_') && !config.SUPABASE_ANON_KEY.includes('YOUR_'));
const instagramUrl = config.INSTAGRAM_URL || 'https://www.instagram.com/nnc.creative/';
const whatsapp = String(config.WHATSAPP_NUMBER || '').replace(/\D/g, '');
const emailValue = String(config.CONTACT_EMAIL || '').trim();
const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailValue) ? emailValue : '';
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let allProjects = [];
let activeCategory = 'all';

const esc = (value = '') => String(value ?? '').replace(/[&<>'"]/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[char]));

/* Portfolio */
function preview(project) {
  const url = esc(project.media_url);
  return project.media_type === 'video'
    ? `<div class="project-media"><video src="${url}#t=0.1" muted playsinline preload="metadata"></video><span class="video-tag">Video</span></div>`
    : `<div class="project-media"><img src="${url}" alt="" loading="lazy" decoding="async"></div>`;
}
const categoryOf = project => project.category?.name || 'Creative';

function showEmpty(title, text) {
  $('projectGrid').innerHTML = `<div class="empty-state"><div><h3>${esc(title)}</h3><p>${esc(text)}</p></div><a class="button" href="${esc(instagramUrl)}" target="_blank" rel="noopener noreferrer">View work on Instagram</a></div>`;
}
function renderFilters(categories) {
  const used = new Set(allProjects.map(project => project.category?.name).filter(Boolean));
  const names = categories.map(category => category.name).filter(name => used.has(name));
  $('categoryFilters').hidden = names.length < 2;
  $('categoryFilters').innerHTML = ['all', ...names].map(name => `<button type="button" class="filter-button${name === activeCategory ? ' active' : ''}" aria-pressed="${name === activeCategory}" data-category="${esc(name)}">${name === 'all' ? 'All work' : esc(name)}</button>`).join('');
}
function renderProjects() {
  const list = activeCategory === 'all' ? allProjects : allProjects.filter(project => project.category?.name === activeCategory);
  $('projectCount').textContent = list.length ? `${list.length} ${list.length === 1 ? 'project' : 'projects'}` : '';
  if (!list.length) return showEmpty('New projects are on the way', 'Until then, see recent designs and videos on Instagram.');
  $('projectGrid').innerHTML = list.map(project => `
    <article class="project-card${project.is_featured ? ' is-featured' : ''}" tabindex="0" role="button" aria-label="View project: ${esc(project.title)}" data-project-id="${esc(project.id)}">
      ${preview(project)}
      <h3>${esc(project.title)}</h3>
      <p>${esc(categoryOf(project))}${project.client_name ? ` for ${esc(project.client_name)}` : ''}</p>
    </article>`).join('');
}
function renderCaseStudies() {
  const cases = allProjects.filter(project => project.is_featured && project.project_details).slice(0, 3);
  $('caseStudies').hidden = !cases.length;
  $('caseList').innerHTML = cases.map(project => `
    <article class="case-study">${preview(project)}<div><h3>${esc(project.title)}</h3><p>${esc(project.description || categoryOf(project))}</p><button class="button" type="button" data-project-id="${esc(project.id)}">Read case study</button></div></article>`).join('');
}
function openProject(id) {
  const project = allProjects.find(item => item.id === id);
  if (!project) return;
  const url = esc(project.media_url);
  const media = project.media_type === 'video'
    ? `<video class="dialog-media" src="${url}" controls playsinline preload="metadata"></video>`
    : `<img class="dialog-media" src="${url}" alt="${esc(project.title)}">`;
  $('dialogContent').innerHTML = `${media}<div class="dialog-body"><h2 id="dialogTitle">${esc(project.title)}</h2><p>${esc(categoryOf(project))}${project.client_name ? ` for ${esc(project.client_name)}` : ''}</p>${project.description ? `<p>${esc(project.description)}</p>` : ''}${project.project_details ? `<h3>Project details</h3><p>${esc(project.project_details)}</p>` : ''}</div>`;
  $('projectDialog').showModal();
}
async function loadPortfolio() {
  if (!isConfigured) return renderProjects();
  if (!window.supabase) throw new Error('Supabase library did not load');
  const client = window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY);
  const [categoryResult, projectResult] = await Promise.all([
    client.from('categories').select('id,name,slug').order('name'),
    client.from('projects').select('id,title,description,project_details,client_name,media_url,media_type,is_featured,sort_order,created_at,category:categories(name,slug)').eq('is_published', true).order('is_featured', {ascending:false}).order('sort_order', {ascending:true}).order('created_at', {ascending:false})
  ]);
  if (categoryResult.error || projectResult.error) throw categoryResult.error || projectResult.error;
  allProjects = projectResult.data || [];
  renderFilters(categoryResult.data || []);
  renderProjects();
  renderCaseStudies();
}

$('categoryFilters').addEventListener('click', event => {
  const button = event.target.closest('[data-category]');
  if (!button) return;
  activeCategory = button.dataset.category;
  $('categoryFilters').querySelectorAll('button').forEach(item => {
    item.classList.toggle('active', item === button);
    item.setAttribute('aria-pressed', String(item === button));
  });
  renderProjects();
});
for (const root of [$('projectGrid'), $('caseList')]) root.addEventListener('click', event => {
  const target = event.target.closest('[data-project-id]');
  if (target) openProject(target.dataset.projectId);
});
$('projectGrid').addEventListener('keydown', event => {
  const card = event.target.closest('[data-project-id]');
  if (!card || (event.key !== 'Enter' && event.key !== ' ')) return;
  event.preventDefault();
  openProject(card.dataset.projectId);
});
$('dialogClose').addEventListener('click', () => $('projectDialog').close());
$('projectDialog').addEventListener('click', event => { if (event.target === $('projectDialog')) $('projectDialog').close(); });
$('projectDialog').addEventListener('close', () => { $('dialogContent').innerHTML = ''; });

/* Contact */
document.querySelectorAll('[data-instagram]').forEach(link => { link.href = instagramUrl; });
if (whatsapp) {
  $('whatsappLink').href = $('whatsappFloat').href = `https://wa.me/${whatsapp}`;
  $('whatsappItem').hidden = $('whatsappFloat').hidden = false;
}
if (email) {
  $('emailLink').href = `mailto:${email}`;
  $('emailText').textContent = email;
  $('emailItem').hidden = false;
}
document.querySelectorAll('[data-service]').forEach(link => {
  $('serviceSelect').add(new Option(link.dataset.service, link.dataset.service));
  link.addEventListener('click', () => { $('serviceSelect').value = link.dataset.service; });
});
$('serviceSelect').add(new Option('Something else', 'Something else'));
$('enquirySubmit').textContent = whatsapp ? 'Continue on WhatsApp' : email ? 'Continue by email' : 'Copy message for Instagram';

$('enquiryForm').addEventListener('submit', async event => {
  event.preventDefault();
  const data = new FormData(event.target);
  const text = `Hi NNC.CREATIVE, I'm ${data.get('name').trim()}.\nService: ${data.get('service')}\n\n${data.get('message').trim()}`;
  const result = $('enquiryResult');
  const showLink = (message, href, label) => {
    result.innerHTML = `<p>${esc(message)}</p><a class="button" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
  };
  if (whatsapp) {
    const href = `https://wa.me/${whatsapp}?text=${encodeURIComponent(text)}`;
    window.open(href, '_blank', 'noopener');
    return showLink('Press send in WhatsApp to finish. If it did not open, use this button.', href, 'Open WhatsApp');
  }
  if (email) {
    const href = `mailto:${email}?subject=${encodeURIComponent(`Project enquiry: ${data.get('service')}`)}&body=${encodeURIComponent(text)}`;
    window.location.href = href;
    return showLink('Press send in your email app to finish. If it did not open, use this button.', href, 'Open email');
  }
  try {
    await Promise.race([
      navigator.clipboard.writeText(text),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Copy timed out')), 1200))
    ]);
    showLink('Message copied. Open the Instagram chat, paste it and press send.', 'https://ig.me/m/nnc.creative', 'Open Instagram chat');
  } catch {
    showLink('We could not copy your message. Please select and copy it from the form, then open Instagram.', 'https://ig.me/m/nnc.creative', 'Open Instagram chat');
  }
});

/* Navigation and reveal */
const setMenu = open => {
  $('mainNav').classList.toggle('open', open);
  $('menuToggle').setAttribute('aria-expanded', String(open));
  $('menuToggle').textContent = open ? 'Close' : 'Menu';
};
$('menuToggle').addEventListener('click', () => setMenu(!$('mainNav').classList.contains('open')));
$('mainNav').addEventListener('click', event => { if (event.target.closest('a')) setMenu(false); });
document.addEventListener('keydown', event => { if (event.key === 'Escape') setMenu(false); });
$('year').textContent = new Date().getFullYear();

if (!reduceMotion && 'IntersectionObserver' in window) {
  document.documentElement.classList.add('js');
  const observer = new IntersectionObserver(entries => entries.forEach(entry => {
    if (!entry.isIntersecting) return;
    entry.target.classList.add('shown');
    observer.unobserve(entry.target);
  }), {rootMargin:'0px 0px -8% 0px'});
  document.querySelectorAll('[data-reveal]').forEach(item => observer.observe(item));
}

loadPortfolio().catch(error => {
  console.error('NNC portfolio error:', error);
  $('projectCount').textContent = '';
  showEmpty('Projects could not load', 'Please refresh the page, or see recent work on Instagram.');
});
