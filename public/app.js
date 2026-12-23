const $ = id => document.getElementById(id);
const instagramUrl = 'https://www.instagram.com/nnc.creative/';
const pageCategory = document.body.dataset.category || '';
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let whatsapp = '';
let online = false; // true when the site is running with its backend
let allProjects = [];
let activeCategory = pageCategory || 'all';

const esc = (value = '') => String(value ?? '').replace(/[&<>'"]/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[char]));

/* Portfolio */
const isVideo = project => project.mime.startsWith('video/');
const mediaUrl = id => `media/${esc(id)}`;
function preview(project) {
  const picture = project.poster_id || (isVideo(project) ? '' : project.media_id);
  const inner = picture ? `<img src="${mediaUrl(picture)}" alt="" loading="lazy" decoding="async">` : `<video src="${mediaUrl(project.media_id)}#t=0.1" muted playsinline preload="metadata"></video>`;
  return `<div class="project-media">${inner}${isVideo(project) ? '<span class="video-tag">Play video</span>' : ''}</div>`;
}
const categoryOf = project => project.category || 'Creative';

function showEmpty(title, text) {
  $('projectGrid').innerHTML = `<div class="empty-state"><div><h3>${esc(title)}</h3><p>${esc(text)}</p></div><a class="button" href="${esc(instagramUrl)}" target="_blank" rel="noopener noreferrer">View work on Instagram</a></div>`;
}
function renderFilters(categories) {
  const used = categories.filter(category => allProjects.some(project => project.category_slug === category.slug));
  $('categoryFilters').hidden = Boolean(pageCategory) || used.length < 2;
  $('categoryFilters').innerHTML = [{ slug: 'all', name: 'All work' }, ...used].map(({ slug, name }) => `<button type="button" class="filter-button${slug === activeCategory ? ' active' : ''}" aria-pressed="${slug === activeCategory}" data-category="${esc(slug)}">${esc(name)}</button>`).join('');
}
function renderProjects() {
  const list = activeCategory === 'all' ? allProjects : allProjects.filter(project => project.category_slug === activeCategory);
  $('projectCount').textContent = list.length ? `${list.length} ${list.length === 1 ? 'project' : 'projects'}` : '';
  if (!list.length) return showEmpty('New projects are on the way', 'Until then, see recent designs and videos on Instagram.');
  $('projectGrid').innerHTML = list.map(project => `
    <article class="project-card${project.featured ? ' is-featured' : ''}" tabindex="0" role="button" aria-label="View project: ${esc(project.title)}" data-project-id="${esc(project.id)}">
      ${preview(project)}
      <h3>${esc(project.title)}</h3>
      <p>${esc(categoryOf(project))}${project.client ? ` for ${esc(project.client)}` : ''}</p>
    </article>`).join('');
}
function renderCaseStudies() {
  if (!$('caseStudies')) return;
  const cases = allProjects.filter(project => project.featured && project.details).slice(0, 3);
  $('caseStudies').hidden = !cases.length;
  $('caseList').innerHTML = cases.map(project => `
    <article class="case-study">${preview(project)}<div><h3>${esc(project.title)}</h3><p>${esc(project.description || categoryOf(project))}</p><button class="button" type="button" data-project-id="${esc(project.id)}">Read case study</button></div></article>`).join('');
}
function openProject(id) {
  const project = allProjects.find(item => item.id === id);
  if (!project) return;
  const url = mediaUrl(project.media_id);
  const media = isVideo(project)
    ? `<video class="dialog-media" src="${url}" controls playsinline preload="metadata"${project.poster_id ? ` poster="${mediaUrl(project.poster_id)}"` : ''}></video>`
    : `<img class="dialog-media" src="${url}" alt="${esc(project.title)}">`;
  $('dialogContent').innerHTML = `${media}<div class="dialog-body"><h2 id="dialogTitle">${esc(project.title)}</h2><p>${esc(categoryOf(project))}${project.client ? ` for ${esc(project.client)}` : ''}</p>${project.description ? `<p>${esc(project.description)}</p>` : ''}${project.details ? `<h3>Project details</h3><p>${esc(project.details)}</p>` : ''}</div>`;
  $('projectDialog').showModal();
}
async function loadSite() {
  const response = await fetch('api/site');
  if (response.status === 404 || response.status === 405) return renderProjects(); // plain static hosting
  if (!response.ok) throw new Error(`Server replied ${response.status}`);
  const site = await response.json();
  online = true;
  allProjects = site.projects;
  renderFilters(site.categories);
  renderProjects();
  renderCaseStudies();
  setupContact(site.settings);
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
for (const root of [$('projectGrid'), $('caseList')].filter(Boolean)) root.addEventListener('click', event => {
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
function setupContact(settings) {
  whatsapp = settings.whatsapp || '';
  if (whatsapp) {
    $('whatsappFloat').href = `https://wa.me/${whatsapp}`;
    // On the home page it waits until the hero, with its own buttons, is out of view.
    if ($('home')) new IntersectionObserver(([hero]) => { $('whatsappFloat').hidden = hero.isIntersecting; }).observe($('home'));
    else $('whatsappFloat').hidden = false;
  }
  if (!$('enquiryForm')) return;
  $('enquirySubmit').textContent = 'Send enquiry';
  if (whatsapp) {
    $('whatsappLink').href = `https://wa.me/${whatsapp}`;
    $('whatsappItem').hidden = false;
  }
  if (settings.email) {
    $('emailLink').href = `mailto:${settings.email}`;
    $('emailText').textContent = settings.email;
    $('emailItem').hidden = false;
  }
}
function setupForm() {
  document.querySelectorAll('[data-service]').forEach(link => {
    $('serviceSelect').add(new Option(link.dataset.service, link.dataset.service));
    link.addEventListener('click', () => { $('serviceSelect').value = link.dataset.service; });
  });
  $('serviceSelect').add(new Option('Something else', 'Something else'));
  $('enquiryForm').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.target, button = $('enquirySubmit'), result = $('enquiryResult');
    const data = Object.fromEntries(new FormData(form));
    const text = `Hi NNC.CREATIVE, I'm ${data.name.trim()} (${data.contact.trim()}).\nService: ${data.service}\n\n${data.message.trim()}`;
    const show = (message, href, label) => {
      result.innerHTML = `<p>${esc(message)}</p>${href ? `<a class="button" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>` : ''}`;
    };
    button.disabled = true;
    try {
      if (online) {
        const response = await fetch('api/enquiries', { method: 'POST', body: JSON.stringify(data) });
        if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || 'Your enquiry could not be sent. Please try again.');
        form.reset();
        return show("Thank you. Your enquiry has been sent and we'll reply to the contact you gave.", whatsapp && `https://wa.me/${whatsapp}?text=${encodeURIComponent(text)}`, 'Also send on WhatsApp');
      }
      await Promise.race([navigator.clipboard.writeText(text), new Promise((_, reject) => setTimeout(reject, 1200))]);
      show('Message copied. Open the Instagram chat, paste it and press send.', 'https://ig.me/m/nnc.creative', 'Open Instagram chat');
    } catch (error) {
      show(online ? error.message : 'We could not copy your message. Please select and copy it from the form, then open Instagram.', 'https://ig.me/m/nnc.creative', 'Open Instagram chat');
    } finally { button.disabled = false; }
  });
}
if ($('enquiryForm')) setupForm();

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

loadSite().catch(error => {
  console.error('NNC portfolio error:', error);
  $('projectCount').textContent = '';
  showEmpty('Projects could not load', 'Please refresh the page, or see recent work on Instagram.');
});
