const config = window.NNC_CONFIG || {};
const configured = Boolean(config.SUPABASE_URL && config.SUPABASE_ANON_KEY && !config.SUPABASE_URL.includes('YOUR_') && !config.SUPABASE_ANON_KEY.includes('YOUR_'));
const supabase = (configured && window.supabase) ? window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY) : null;
const $ = id => document.getElementById(id);
let currentUser = null;
let categories = [];
let projects = [];
const MAX_FILE_SIZE = 50 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime']);

function escapeHtml(value = '') {
  return String(value).replace(/[&<>'"]/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[char]));
}
function notify(message) {
  const toast = $('adminToast');
  toast.textContent = message;
  toast.classList.add('show');
  window.setTimeout(() => toast.classList.remove('show'), 2800);
}
function setMessage(id, message, error = false) {
  $(id).textContent = message;
  $(id).style.color = error ? '#ff9b9b' : 'var(--cyan)';
}
function setBusy(button, busy, text = 'Please wait...') {
  if (busy) {
    button.dataset.originalText = button.innerHTML;
    button.disabled = true;
    button.textContent = text;
  } else {
    button.disabled = false;
    if (button.dataset.originalText) button.innerHTML = button.dataset.originalText;
  }
}

async function verifyAdmin(user) {
  const { data, error } = await supabase.from('admin_users').select('user_id').eq('user_id', user.id).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('This account is not on the admin allow-list. Add its user ID to the admin_users table in Supabase.');
}
function showDashboard(user) {
  currentUser = user;
  $('loginPanel').hidden = true;
  $('dashboard').hidden = false;
  loadDashboard().catch(error => notify(`Could not load dashboard: ${error.message}`));
}
function showLogin() {
  currentUser = null;
  $('dashboard').hidden = true;
  $('loginPanel').hidden = false;
}

async function loadCategories() {
  const { data, error } = await supabase.from('categories').select('id,name,slug').order('name');
  if (error) throw error;
  categories = data || [];
  const select = $('projectCategory');
  const previous = select.value;
  select.innerHTML = '<option value="">Uncategorised</option>' + categories.map(cat => `<option value="${escapeHtml(cat.id)}">${escapeHtml(cat.name)}</option>`).join('');
  if (categories.some(cat => cat.id === previous)) select.value = previous;
  $('categoryList').innerHTML = categories.length ? categories.map(cat => `<span class="category-chip">${escapeHtml(cat.name)}<button type="button" title="Delete ${escapeHtml(cat.name)}" data-delete-category="${escapeHtml(cat.id)}">×</button></span>`).join('') : '<span class="muted">No categories created yet.</span>';
}
async function loadProjects() {
  const { data, error } = await supabase.from('projects').select('id,title,description,project_details,client_name,media_url,media_path,media_type,is_featured,is_published,category_id,category:categories(name)').order('created_at',{ascending:false});
  if (error) throw error;
  projects = data || [];
  $('totalCount').textContent = projects.length;
  $('publishedCount').textContent = projects.filter(p => p.is_published).length;
  $('featuredCount').textContent = projects.filter(p => p.is_featured).length;
  $('adminProjectList').innerHTML = projects.length ? projects.map(project => `
    <article class="admin-project-row">
      ${project.media_type === 'video' ? `<video class="admin-project-thumb" src="${escapeHtml(project.media_url)}" muted preload="metadata"></video>` : `<img class="admin-project-thumb" src="${escapeHtml(project.media_url || '')}" alt="">`}
      <div class="admin-project-info"><strong>${escapeHtml(project.title)}</strong><span>${escapeHtml(project.client_name || 'No client')} · ${escapeHtml(project.category?.name || 'Uncategorised')}</span><div class="status-pills"><span class="${project.is_published ? '' : 'unpublished'}">${project.is_published ? 'Published' : 'Unpublished'}</span>${project.is_featured ? '<span>Featured</span>' : ''}</div></div>
      <div class="row-actions"><button type="button" data-edit-project="${escapeHtml(project.id)}">Edit</button><button type="button" data-toggle-publish="${escapeHtml(project.id)}">${project.is_published ? 'Unpublish' : 'Publish'}</button><button type="button" class="delete" data-delete-project="${escapeHtml(project.id)}">Delete</button></div>
    </article>`).join('') : '<p class="muted">No projects yet. Add your first project using the form above.</p>';
}
async function loadDashboard() {
  await Promise.all([loadCategories(), loadProjects()]);
}

function resetProjectForm() {
  $('projectForm').reset();
  $('projectId').value = '';
  $('existingMediaPath').value = '';
  $('isPublished').checked = true;
  $('editorTitle').textContent = 'Add a project';
  $('saveProjectButton').innerHTML = 'Save project <span>↗</span>';
  $('fileHelp').textContent = 'Images and MP4 / WebM / MOV videos are supported. A media file is required for a new project.';
  setMessage('projectMessage','');
}
function editProject(project) {
  $('projectId').value = project.id;
  $('existingMediaPath').value = project.media_path || '';
  $('projectTitle').value = project.title || '';
  $('projectCategory').value = project.category_id || '';
  $('clientName').value = project.client_name || '';
  $('projectDescription').value = project.description || '';
  $('projectDetails').value = project.project_details || '';
  $('isFeatured').checked = Boolean(project.is_featured);
  $('isPublished').checked = Boolean(project.is_published);
  $('projectFile').value = '';
  $('editorTitle').textContent = 'Edit project';
  $('saveProjectButton').innerHTML = 'Update project <span>↗</span>';
  $('fileHelp').textContent = 'Current media will stay in place unless you choose a replacement file.';
  setMessage('projectMessage','Editing: ' + project.title);
  $('projectTitle').focus();
  window.scrollTo({top:0,behavior:'smooth'});
}
function slugify(value) {
  return value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,55) || `category-${Date.now()}`;
}
async function uploadMedia(file) {
  if (!ALLOWED_TYPES.has(file.type)) throw new Error('File type not supported. Use JPG, PNG, WebP, GIF, MP4, WebM or MOV.');
  if (file.size > MAX_FILE_SIZE) throw new Error('File is larger than 50 MB. Please compress it and try again.');
  const safeName = file.name.toLowerCase().replace(/[^a-z0-9._-]+/g,'-').slice(-90);
  const path = `${crypto.randomUUID()}-${safeName}`;
  const { error } = await supabase.storage.from('portfolio').upload(path, file, {cacheControl:'3600',upsert:false,contentType:file.type});
  if (error) throw error;
  const { data } = supabase.storage.from('portfolio').getPublicUrl(path);
  return {path,url:data.publicUrl,type:file.type.startsWith('video/') ? 'video' : 'image'};
}
async function removeMedia(path) {
  if (!path) return;
  const { error } = await supabase.storage.from('portfolio').remove([path]);
  if (error) console.warn('Could not remove old media file:', error.message);
}

$('loginForm').addEventListener('submit', async event => {
  event.preventDefault();
  if (!supabase) return setMessage('loginMessage','Add your Supabase URL and anon key to config.js first.',true);
  const button = $('loginForm').querySelector('button[type="submit"]');
  setBusy(button,true,'Signing in...');
  setMessage('loginMessage','');
  try {
    const { data, error } = await supabase.auth.signInWithPassword({email:$('loginEmail').value.trim(),password:$('loginPassword').value});
    if (error) throw error;
    await verifyAdmin(data.user);
    showDashboard(data.user);
  } catch (error) {
    await supabase.auth.signOut();
    setMessage('loginMessage',error.message || 'Sign-in failed.',true);
  } finally { setBusy(button,false); }
});
$('logoutButton').addEventListener('click', async () => {
  await supabase.auth.signOut();
  showLogin();
});
$('projectForm').addEventListener('submit', async event => {
  event.preventDefault();
  const button = $('saveProjectButton');
  setBusy(button,true,'Saving project...');
  setMessage('projectMessage','');
  let newUpload = null;
  let recordSaved = false;
  try {
    const id = $('projectId').value;
    const selectedFile = $('projectFile').files[0];
    const existing = projects.find(project => project.id === id);
    if (!id && !selectedFile) throw new Error('Please choose an image or video for this project.');
    if (selectedFile) newUpload = await uploadMedia(selectedFile);
    const payload = {
      title:$('projectTitle').value.trim(),
      category_id:$('projectCategory').value || null,
      client_name:$('clientName').value.trim() || null,
      description:$('projectDescription').value.trim() || null,
      project_details:$('projectDetails').value.trim() || null,
      is_featured:$('isFeatured').checked,
      is_published:$('isPublished').checked,
      updated_at:new Date().toISOString()
    };
    if (newUpload) {
      payload.media_url = newUpload.url;
      payload.media_path = newUpload.path;
      payload.media_type = newUpload.type;
    }
    let result;
    if (id) result = await supabase.from('projects').update(payload).eq('id',id).select().single();
    else result = await supabase.from('projects').insert(payload).select().single();
    if (result.error) throw result.error;
    recordSaved = true;
    if (newUpload && existing?.media_path) await removeMedia(existing.media_path);
    resetProjectForm();
    notify(id ? 'Project updated successfully.' : 'Project added successfully.');
    await loadProjects().catch(() => setMessage('projectMessage','Saved. Press Refresh to update the list; do not add it again.',true));
  } catch (error) {
    if (newUpload?.path && !recordSaved) await removeMedia(newUpload.path);
    setMessage('projectMessage',error.message || 'Could not save project.',true);
  } finally { setBusy(button,false); }
});
$('resetFormButton').addEventListener('click', resetProjectForm);
$('refreshButton').addEventListener('click', () => loadDashboard().then(() => notify('Dashboard refreshed.')).catch(error => notify(error.message)));
$('categoryForm').addEventListener('submit', async event => {
  event.preventDefault();
  const name = $('newCategoryName').value.trim();
  if (!name) return;
  const slug = slugify(name);
  const { error } = await supabase.from('categories').insert({name,slug});
  if (error) return notify(error.message.includes('duplicate') ? 'A category with this name or slug already exists.' : error.message);
  $('newCategoryName').value = '';
  notify('Category added.');
  await loadCategories().catch(error => notify(error.message));
});
$('categoryList').addEventListener('click', async event => {
  const button = event.target.closest('[data-delete-category]');
  if (!button) return;
  const category = categories.find(item => item.id === button.dataset.deleteCategory);
  if (!category || !window.confirm(`Delete category "${category.name}"? Projects will remain but become uncategorised.`)) return;
  const { error } = await supabase.from('categories').delete().eq('id',category.id);
  if (error) return notify(error.message);
  await loadDashboard();
  notify('Category deleted.');
});
$('adminProjectList').addEventListener('click', async event => {
  const editButton = event.target.closest('[data-edit-project]');
  const publishButton = event.target.closest('[data-toggle-publish]');
  const deleteButton = event.target.closest('[data-delete-project]');
  if (editButton) {
    const project = projects.find(item => item.id === editButton.dataset.editProject);
    if (project) editProject(project);
  } else if (publishButton) {
    const project = projects.find(item => item.id === publishButton.dataset.togglePublish);
    if (!project) return;
    const { error } = await supabase.from('projects').update({is_published:!project.is_published,updated_at:new Date().toISOString()}).eq('id',project.id);
    if (error) return notify(error.message);
    await loadProjects();
    notify(project.is_published ? 'Project unpublished.' : 'Project published.');
  } else if (deleteButton) {
    const project = projects.find(item => item.id === deleteButton.dataset.deleteProject);
    if (!project || !window.confirm(`Permanently delete "${project.title}"?`)) return;
    const { error } = await supabase.from('projects').delete().eq('id',project.id);
    if (error) return notify(error.message);
    await removeMedia(project.media_path);
    if ($('projectId').value === project.id) resetProjectForm();
    await loadProjects();
    notify('Project deleted.');
  }
});

if (!supabase) {
  $('loginPanel').hidden = false;
  setMessage('loginMessage','Setup required: add your Supabase project URL and anon/publishable key in config.js.',true);
} else {
  supabase.auth.getSession().then(async ({data:{session}}) => {
    if (!session?.user) return;
    try { await verifyAdmin(session.user); showDashboard(session.user); }
    catch (error) { await supabase.auth.signOut(); showLogin(); setMessage('loginMessage',error.message,true); }
  }).catch(error => setMessage('loginMessage',error.message,true));
}
