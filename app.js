const key = 'donde-lo-puse.objetos';
const get = id => document.getElementById(id);
const search = get('search');
const clearSearch = get('clear-search');
const list = get('items');
const editor = get('editor');
const home = get('home');
const homeHeader = get('home-header');
const addButton = get('add');
const nameInput = get('item-title');
const placeInput = get('place');
const containerInput = get('container');
const notes = get('notes');
const photoFile = get('photo-file');
const choosePhoto = get('choose-photo');
const photoPreview = get('photo-preview');
const openPhoto = get('open-photo');
const photoViewer = get('photo-viewer');
const fullPhoto = get('full-photo');
const removePhoto = get('remove-photo');
const saveButton = get('save-object');
const editorTitle = get('editor-title');
const notice = get('notice');
const backupMenu = get('backup-menu');
const homeMenu = get('home-menu');
const backupDialog = get('backup-dialog');
const backupStatus = get('backup-status');
let objects = [];
let places = [];
let containers = [];
let editing = null;
let editorOpener;
let readable = true;
let photo = null;
let photoSelection = 0;
let photoScrollTop = 0;

function validPlace(value) {
  return typeof value === 'string' && value.trim() && value.length <= 200;
}

function validObject(item) {
  return item && typeof item.id === 'string' && item.id &&
    typeof item.name === 'string' && item.name.trim() && item.name.length <= 100 &&
    validPlace(item.place) &&
    (item.container === undefined || validPlace(item.container)) &&
    typeof item.notes === 'string' && item.notes.length <= 500 &&
    (item.photo === undefined || (typeof item.photo === 'string' && item.photo.length <= 100000 &&
      /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(item.photo)));
}

try {
  const saved = JSON.parse(localStorage.getItem(key) ?? '[]');
  const savedObjects = Array.isArray(saved) ? saved : saved?.objects;
  const savedPlaces = Array.isArray(saved) ? [] : saved?.places;
  const savedContainers = saved?.containers === undefined ? [] : saved.containers;
  if (!Array.isArray(savedContainers) || !savedContainers.every(validPlace) ||
      !Array.isArray(savedObjects) || !savedObjects.every(validObject) ||
      !Array.isArray(savedPlaces) || !savedPlaces.every(validPlace)) throw new Error();
  objects = savedObjects;
  places = collectLocations(savedPlaces, objects, 'place');
  containers = collectLocations(savedContainers, objects, 'container');
} catch {
  readable = false;
  get('add').disabled = true;
  get('backup').disabled = true;
  notice.textContent = 'No se pudieron leer tus objetos. Puedes importar una copia desde el menú superior.';
}

function collectLocations(saved, items, field) {
  return [...new Set([...saved, ...items.map(item => item[field]).filter(Boolean)])]
    .sort((a, b) => a.localeCompare(b, 'es'));
}

function save(next, nextPlaces = places, nextContainers = containers) {
  const placeCatalog = collectLocations(nextPlaces, next, 'place');
  const containerCatalog = collectLocations(nextContainers, next, 'container');
  localStorage.setItem(key, JSON.stringify({ objects: next, places: placeCatalog, containers: containerCatalog }));
  objects = next;
  places = placeCatalog;
  containers = containerCatalog;
}

function normalize(value) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es');
}

function element(tag, value) {
  const node = document.createElement(tag);
  node.textContent = value;
  return node;
}

function render() {
  clearSearch.hidden = search.value.length === 0;
  const terms = normalize(search.value).trim().split(/\s+/);
  const visible = objects.filter(item => {
    const haystack = normalize([item.name, item.place, item.container, item.notes].join(' '));
    return terms.every(term => haystack.includes(term));
  });
  get('status').textContent = !readable ? '' : visible.length
    ? (visible.length === 1 ? '1 objeto' : visible.length + ' objetos')
    : (search.value.trim() ? 'No encontramos ningún objeto con esa búsqueda.'
      : 'Cuando guardes un objeto, aparecerá aquí.');
  let closeOpenActions;
  list.replaceChildren(...visible.map(item => {
    const row = element('li', '');
    const button = element('button', '');
    button.className = 'object-row';
    button.type = 'button';
    button.setAttribute('aria-controls', 'editor');
    const name = element('span', item.name);
    name.className = 'object-name';
    const place = element('span', item.place);
    button.append(name, place);
    if (item.container) button.append(element('span', item.container));
    const remove = element('button', 'Borrar');
    remove.type = 'button';
    remove.className = 'row-delete';
    remove.setAttribute('aria-label', 'Borrar ' + item.name);
    remove.hidden = true;
    remove.onclick = () => deleteObject(item);
    const closeActions = () => {
      row.classList.remove('swipe-open');
      remove.hidden = true;
      closeOpenActions = undefined;
    };
    const openActions = () => {
      closeOpenActions?.();
      row.classList.add('swipe-open');
      remove.hidden = false;
      closeOpenActions = closeActions;
    };
    let start;
    let swiped = false;
    button.onpointerdown = event => {
      if (!event.isPrimary || event.button !== 0) return;
      start = event;
      swiped = false;
    };
    button.onpointercancel = () => { start = undefined; };
    button.onpointerup = event => {
      if (start?.pointerId !== event.pointerId) return;
      const horizontal = event.clientX - start.clientX;
      const vertical = event.clientY - start.clientY;
      start = undefined;
      if (Math.abs(horizontal) < 40 || Math.abs(horizontal) <= Math.abs(vertical) * 1.35) return;
      swiped = true;
      if (horizontal < 0) openActions();
      else if (!remove.hidden) closeActions();
    };
    button.onclick = event => {
      if (swiped && event.detail > 0) {
        swiped = false;
        return;
      }
      if (!remove.hidden) {
        closeActions();
        return;
      }
      openEditor(item, button);
    };
    button.setAttribute('aria-keyshortcuts', 'ArrowLeft');
    row.onkeydown = event => {
      if (event.key === 'ArrowLeft' && event.target === button) {
        event.preventDefault();
        openActions();
        remove.focus();
      } else if (event.key === 'Escape' && !remove.hidden) {
        closeActions();
        button.focus();
      }
    };
    row.append(button, remove);
    return row;
  }));
}

function openEditor(item, opener = addButton) {
  editing = item?.id ?? null;
  editorOpener = opener;
  saveButton.textContent = editing ? 'Guardar cambios' : 'Guardar objeto';
  nameInput.value = item?.name ?? '';
  updateEditorTitle();
  setPlacesOpen(false);
  setContainersOpen(false);
  placeInput.value = item?.place ?? '';
  containerInput.value = item?.container ?? '';
  notes.value = item?.notes ?? '';
  photoSelection++;
  photoFile.value = '';
  saveButton.disabled = false;
  showPhoto(item?.photo ?? null);
  get('form-error').textContent = '';
  home.hidden = true;
  homeHeader.hidden = true;
  editor.hidden = false;
  editor.scrollTop = 0;
  (item ? editorTitle : nameInput).focus();
}

function setupLocationPicker(input, picker, list, toggle, getCatalog) {
  function setOpen(open, filter = '') {
    list.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (!open) return;
    const searchText = normalize(filter.trim());
    const options = getCatalog().filter(value => normalize(value).includes(searchText)).map(value => {
      const option = element('button', value);
      option.type = 'button';
      option.onclick = () => {
        input.value = value;
        toggle.focus({ preventScroll: true });
        setOpen(false);
      };
      return option;
    });
    list.replaceChildren(...(options.length ? options : [element('p', 'No hay opciones guardadas que coincidan.')]));
    list.scrollTop = 0;
  }
  toggle.onclick = () => setOpen(list.hidden);
  input.addEventListener('focus', () => setOpen(true));
  input.addEventListener('input', () => setOpen(true, input.value));
  picker.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !list.hidden) {
      toggle.focus();
      setOpen(false);
    }
  });
  document.addEventListener('click', event => {
    if (!picker.contains(event.target) && !list.hidden) setOpen(false);
  });
  return setOpen;
}

const setPlacesOpen = setupLocationPicker(placeInput, get('place-picker'), get('saved-places'),
  get('toggle-places'), () => places);
const setContainersOpen = setupLocationPicker(containerInput, get('container-picker'), get('saved-containers'),
  get('toggle-containers'), () => containers);

function resolveLocation(value, catalog) {
  return catalog.find(entry => entry === value) ??
    catalog.find(entry => entry.localeCompare(value, 'es', { sensitivity: 'accent' }) === 0) ?? value;
}

function updateEditorTitle() {
  editorTitle.textContent = nameInput.value.trim() || 'Objeto';
}

nameInput.addEventListener('input', updateEditorTitle);

function closeEditor() {
  editor.hidden = true;
  home.hidden = false;
  homeHeader.hidden = false;
  photoSelection++;
}

function showPhoto(value) {
  photo = value;
  openPhoto.hidden = !value;
  choosePhoto.setAttribute('aria-label', value ? 'Cambiar foto' : 'Añadir foto');
  if (value) {
    photoPreview.src = value;
    if (!photoViewer.hidden) fullPhoto.src = value;
  } else {
    photoPreview.removeAttribute('src');
  }
}

openPhoto.onclick = () => {
  if (!photo) return;
  photoScrollTop = editor.scrollTop;
  fullPhoto.src = photo;
  editor.hidden = true;
  photoViewer.hidden = false;
  get('photo-viewer-title').focus();
};

function closePhotoViewer() {
  photoViewer.hidden = true;
  fullPhoto.removeAttribute('src');
  editor.hidden = false;
  editor.scrollTop = photoScrollTop;
  (photo ? openPhoto : choosePhoto).focus({ preventScroll: true });
}

get('close-photo').onclick = closePhotoViewer;

async function resizePhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    for (const limit of [800, 600, 400, 250]) {
      const scale = Math.min(1, limit / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const result = canvas.toDataURL('image/jpeg', .72);
      if (result.startsWith('data:image/jpeg;base64,') && result.length <= 100000) return result;
    }
    throw new Error('Photo could not be compressed');
  } finally {
    URL.revokeObjectURL(url);
  }
}

choosePhoto.onclick = () => photoFile.click();
photoFile.onchange = async () => {
  const file = photoFile.files[0];
  if (!file) return;
  const selection = ++photoSelection;
  const error = get('form-error');
  error.textContent = '';
  saveButton.disabled = true;
  photoFile.value = '';
  try {
    const data = await resizePhoto(file);
    if (selection === photoSelection) showPhoto(data);
  } catch {
    if (selection === photoSelection) {
      error.textContent = 'No se pudo abrir la foto. Prueba con otra imagen.';
    }
  } finally {
    if (selection === photoSelection) saveButton.disabled = false;
  }
};

removePhoto.onclick = () => {
  if (!confirm('¿Quitar la foto de este objeto?')) return;
  photoSelection++;
  photoFile.value = '';
  saveButton.disabled = false;
  showPhoto(null);
  get('form-error').textContent = '';
  closePhotoViewer();
};

addButton.onclick = () => openEditor();
get('cancel').onclick = () => {
  closeEditor();
  editorOpener.focus();
};
function deleteObject(item) {
  if (!confirm('¿Borrar «' + item.name + '»?')) return;
  try {
    save(objects.filter(object => object.id !== item.id));
    render();
    search.focus();
    notice.textContent = 'Objeto borrado.';
  } catch {
    notice.textContent = 'No se pudo borrar el objeto.';
  }
}
search.addEventListener('input', render);
clearSearch.onclick = () => {
  search.value = '';
  render();
  search.focus();
};
get('object-form').onsubmit = event => {
  event.preventDefault();
  if (saveButton.disabled) return;
  const id = editing ?? (crypto.randomUUID?.() ??
    Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'));
  const place = resolveLocation(placeInput.value.trim(), places);
  const container = resolveLocation(containerInput.value.trim(), containers);
  const item = { id, name: nameInput.value.trim(), place, notes: notes.value.trim() };
  if (container) item.container = container;
  if (photo) item.photo = photo;
  const error = get('form-error');
  if (!validObject(item)) {
    error.textContent = 'Escribe el nombre del objeto y dónde lo guardaste.';
    return;
  }
  try {
    save(editing ? objects.map(object => object.id === editing ? item : object) : [item, ...objects]);
    closeEditor();
    search.value = '';
    render();
    get('add').focus();
    notice.textContent = '';
  } catch {
    error.textContent = 'No se pudo guardar. Es posible que el navegador se haya quedado sin espacio.';
  }
};

backupMenu.onclick = () => {
  homeMenu.open = false;
  backupDialog.showModal();
};
get('close-backup').onclick = () => backupDialog.close();
backupDialog.addEventListener('close', () => homeMenu.querySelector('summary').focus());

get('backup').onclick = async () => {
  const contents = JSON.stringify({ version: 1, objects, places, containers }, null, 2);
  const date = new Date();
  const stamp = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString().slice(0, 19).replace('T', '_').replaceAll(':', '-');
  const file = new File([contents], 'Localizaciones-' + stamp + '.txt', { type: 'text/plain' });
  const share = { files: [file] };
  backupStatus.textContent = '';
  if (navigator.canShare?.(share)) {
    try {
      await navigator.share(share);
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  backupStatus.textContent = 'Busca la copia en Descargas y muévela a iCloud Drive → Localizaciones.';
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
const fileInput = get('file');
get('restore').onclick = () => {
  backupStatus.textContent = 'Busca la copia en iCloud Drive → Localizaciones o en Descargas.';
  fileInput.click();
};
fileInput.onchange = async () => {
  const file = fileInput.files[0];
  fileInput.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const importedPlaces = data?.places === undefined ? [] : data.places;
    const importedContainers = data?.containers === undefined ? [] : data.containers;
    if (!Array.isArray(importedContainers) || !importedContainers.every(validPlace) || data?.version !== 1 || !Array.isArray(data.objects) || !data.objects.every(validObject) ||
        !Array.isArray(importedPlaces) || !importedPlaces.every(validPlace)) {
      throw new Error();
    }
    const merged = new Map(objects.map(item => [item.id, item]));
    for (const item of data.objects) {
      if (!merged.has(item.id)) merged.set(item.id, item);
    }
    const added = merged.size - objects.length;
    const previousPlaceCount = places.length;
    const previousContainerCount = containers.length;
    save([...merged.values()], collectLocations([...places, ...importedPlaces], data.objects, 'place'),
      collectLocations([...containers, ...importedContainers], data.objects, 'container'));
    const addedContainers = containers.length - previousContainerCount;
    const addedPlaces = places.length - previousPlaceCount;
    readable = true;
    get('add').disabled = false;
    get('backup').disabled = false;
    search.value = '';
    render();
    backupStatus.textContent = added || addedPlaces || addedContainers
      ? 'Objetos añadidos: ' + added + '. Sitios añadidos: ' + addedPlaces + '. Contenedores añadidos: ' + addedContainers + '.'
      : 'La copia no contiene datos nuevos.';
  } catch {
    backupStatus.textContent = 'No se pudo importar la copia. Selecciona un archivo descargado desde esta aplicación.';
  }
};

render();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
