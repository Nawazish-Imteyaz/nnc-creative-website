const config = window.NNC_CONFIG || {};
const isConfigured = Boolean(config.SUPABASE_URL && config.SUPABASE_ANON_KEY && !config.SUPABASE_URL.includes('YOUR_') && !config.SUPABASE_ANON_KEY.includes('YOUR_'));
const supabaseModule = isConfigured ? await import('https://esm.sh/@supabase/supabase-js@2.49.1') : null;
const supabase = supabaseModule ? supabaseModule.createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY) : null;
const projectGrid = document.getElementById('projectGrid');
const filtersRoot = document.getElementById('categoryFilters');
const projectCount = document.getElementById('projectCount');
const dialog = document.getElementById('projectDialog');
const dialogContent = document.getElementById('dialogContent');
let allProjects = [];
let activeCategory = 'all';

const esc = (value = '') => String(value).replace(/[&<>'"]/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[char]));
const toast = (message) => {
  const el = document.getElementById('siteToast');
  el.textContent = message;
  el.classList.add('show');
  window.setTimeout(() => el.classList.remove('show'), 2600);
};

function setupContactLinks() {
  const instagram = config.INSTAGRAM_URL || 'https://www.instagram.com/nnc.creative/';
  document.querySelectorAll('a[href="https://www.instagram.com/nnc.creative/"]').forEach(link => link.href = instagram);
  const whatsapp = String(config.WHATSAPP_NUMBER || '').replace(/\D/g, '');
  if (whatsapp) {
    const link = document.getElementById('whatsappLink');
    link.href = `https://wa.me/${whatsapp}`;
    link.hidden = false;
  }
  const email = String(config.CONTACT_EMAIL || '').trim();
  if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    const link = document.getElementById('emailLink');
    link.href = `mailto:${email}`;
    link.hidden = false;
  }
}

function projectMedia(project, className = '') {
  const url = esc(project.media_url || '');
  if (project.media_type === 'video') return `<video class="${className}" src="${url}" controls playsinline preload="metadata"></video>`;
  return `<img class="${className}" src="${url}" alt="${esc(project.title)}" loading="lazy">`;
}

function renderFilters(categories) {
  const names = ['all', ...categories.map(category => category.name)];
  filtersRoot.innerHTML = names.map(name => `<button class="filter-button${name === activeCategory ? ' active' : ''}" data-category="${esc(name)}">${name === 'all' ? 'All work' : esc(name)}</button>`).join('');
}

function renderProjects() {
  const filtered = activeCategory === 'all' ? allProjects : allProjects.filter(project => project.category?.name === activeCategory);
  projectCount.textContent = `${filtered.length} ${filtered.length === 1 ? 'PROJECT' : 'PROJECTS'}`;
  if (!filtered.length) {
    projectGrid.innerHTML = `<div class="empty-state"><strong>${allProjects.length ? 'No projects in this category yet.' : 'The portfolio is getting ready.'}</strong>${allProjects.length ? 'Choose another category to explore more work.' : 'New work will appear here as soon as it is published.'}</div>`;
    return;
  }
  projectGrid.innerHTML = filtered.map(project => `
    <article class="project-card" tabindex="0" role="button" aria-label="View ${esc(project.title)}" data-project-id="${esc(project.id)}">
      <div class="project-media">${projectMedia(project)}</div>
      <div class="project-meta"><h3>${esc(project.title)}</h3><span class="project-category">${esc(project.category?.name || 'Creative')}</span></div>
      <div class="project-client">${project.client_name ? `FOR ${esc(project.client_name)}` : 'NNC.CREATIVE PROJECT'}</div>
    </article>`).join('');
}

function openProject(project) {
  const media = projectMedia(project, 'dialog-media');
  dialogContent.innerHTML = `${media}<div class="dialog-body"><span class="project-category">${esc(project.category?.name || 'Creative')}</span><h2>${esc(project.title)}</h2>${project.client_name ? `<p><strong>Client / Brand:</strong> ${esc(project.client_name)}</p>` : ''}<p>${esc(project.description || '')}</p>${project.project_details ? `<p><strong>Project details</strong><br>${esc(project.project_details)}</p>` : ''}</div>`;
  dialog.showModal();
}

async function loadPortfolio() {
  if (!supabase) {
    projectCount.textContent = 'PORTFOLIO PREVIEW';
    projectGrid.innerHTML = `<div class="empty-state"><strong>Connect your portfolio database to go live.</strong>Follow the setup guide in the website ZIP. Instagram is already connected: <a href="${esc(config.INSTAGRAM_URL || 'https://www.instagram.com/nnc.creative/')}" target="_blank" rel="noopener noreferrer">@nnc.creative ↗</a></div>`;
    filtersRoot.innerHTML = '<button class="filter-button active" data-category="all">All work</button>';
    return;
  }
  const [categoryResult, projectResult] = await Promise.all([
    supabase.from('categories').select('id,name,slug').order('name'),
    supabase.from('projects').select('id,title,description,project_details,client_name,media_url,media_type,is_featured,sort_order,created_at,category:categories(name,slug)').eq('is_published', true).order('is_featured', {ascending:false}).order('sort_order', {ascending:true}).order('created_at', {ascending:false})
  ]);
  if (categoryResult.error || projectResult.error) {
    projectGrid.innerHTML = '<div class="empty-state"><strong>Portfolio could not be loaded.</strong>Please check the Supabase setup and database policies in the README.</div>';
    projectCount.textContent = 'CONNECTION ISSUE';
    return;
  }
  allProjects = projectResult.data || [];
  renderFilters(categoryResult.data || []);
  renderProjects();
}

filtersRoot.addEventListener('click', event => {
  const button = event.target.closest('[data-category]');
  if (!button) return;
  activeCategory = button.dataset.category;
  filtersRoot.querySelectorAll('.filter-button').forEach(item => item.classList.toggle('active', item === button));
  renderProjects();
});
projectGrid.addEventListener('click', event => {
  if (event.target.closest('video,button,a')) return;
  const card = event.target.closest('[data-project-id]');
  if (!card) return;
  const project = allProjects.find(item => item.id === card.dataset.projectId);
  if (project) openProject(project);
});
projectGrid.addEventListener('keydown', event => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  const card = event.target.closest('[data-project-id]');
  if (!card) return;
  event.preventDefault();
  const project = allProjects.find(item => item.id === card.dataset.projectId);
  if (project) openProject(project);
});
document.getElementById('dialogClose').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });

const menuToggle = document.getElementById('menuToggle');
const mainNav = document.getElementById('mainNav');
menuToggle.addEventListener('click', () => {
  const opened = mainNav.classList.toggle('open');
  menuToggle.setAttribute('aria-expanded', String(opened));
});
mainNav.addEventListener('click', event => {
  if (event.target.closest('a')) {
    mainNav.classList.remove('open');
    menuToggle.setAttribute('aria-expanded', 'false');
  }
});
document.getElementById('year').textContent = new Date().getFullYear();
setupContactLinks();
loadPortfolio().catch(error => {
  console.error('NNC portfolio error:', error);
  projectGrid.innerHTML = '<div class="empty-state"><strong>Something went wrong while loading projects.</strong>Please refresh the page or check your database configuration.</div>';
});
