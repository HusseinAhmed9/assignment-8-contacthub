(function () {
  'use strict';

  /*  Config  */
  const STORAGE_KEY = 'contactHub.contacts';

  const VIEWS = {
    all: {
      title: 'All Contacts',
      subtitle: 'Manage your personal and professional connections'
    },
    favorites: {
      title: 'Favorites',
      subtitle: 'Quick access to starred contacts'
    },
    emergency: {
      title: 'Emergency',
      subtitle: 'Important contacts for urgent calls'
    }
  };

  // Letters (any language) and spaces only, 2-50 characters
  const NAME_REGEX = /^[\p{L} ]{2,50}$/u;
  // Egyptian mobile
  const PHONE_REGEX = /^(?:(?:\+|00)?20)?0?1[0125]\d{8}$/;
  const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  /*  State  */
  let contacts = loadContacts();
  let currentView = 'all';
  let searchTerm = '';
  let editingId = null;
  let photoData = '';
  let submitted = false;
  let pendingAfterHide = null;

  /*  DOM  */
  const $ = (id) => document.getElementById(id);

  const els = {
    totalCount: $('totalCount'),
    favoritesCount: $('favoritesCount'),
    emergencyCount: $('emergencyCount'),
    sectionTitle: $('sectionTitle'),
    sectionSubtitle: $('sectionSubtitle'),
    searchInput: $('searchInput'),
    contactsList: $('contactsList'),
    emptyState: $('emptyState'),
    favoritesList: $('favoritesList'),
    emergencyList: $('emergencyList'),
    modal: $('contactModal'),
    modalTitle: $('modalTitle'),
    form: $('contactForm'),
    saveBtn: $('saveBtn'),
    photoPreview: $('photoPreview'),
    photoInput: $('photoInput'),
    name: $('nameInput'),
    phone: $('phoneInput'),
    email: $('emailInput'),
    address: $('addressInput'),
    group: $('groupInput'),
    notes: $('notesInput'),
    favorite: $('favoriteInput'),
    emergency: $('emergencyInput')
  };

  const contactModal = new bootstrap.Modal(els.modal);

  const Toast = Swal.mixin({
    toast: true,
    position: 'top-end',
    showConfirmButton: false,
    timer: 2200,
    timerProgressBar: true
  });

  /*  Storage  */
  function loadContacts() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (c) => c && typeof c.id === 'string' && typeof c.name === 'string' && typeof c.phone === 'string'
      );
    } catch (err) {
      return [];
    }
  }

  function saveContacts() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(contacts));
      return true;
    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: 'Could not save',
        text: 'Your browser storage is full or unavailable.'
      });
      return false;
    }
  }

  /*  Helpers  */
  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function createId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function initials(name) {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    const first = parts[0] ? parts[0][0] : '?';
    const second = parts.length > 1 ? parts[1][0] : '';
    return (first + second).toUpperCase();
  }

  function colorIndex(name) {
    let sum = 0;
    for (const ch of name) sum += ch.codePointAt(0);
    return sum % 6;
  }

  function cleanPhone(raw) {
    return raw.replace(/[\s\-().]/g, '');
  }

  function phoneKey(phone) {
    return phone.replace(/\D/g, '').slice(-10);
  }

  function telHref(phone) {
    return 'tel:' + phone.replace(/[^\d+]/g, '');
  }

  function isSafePhoto(src) {
    return typeof src === 'string' && /^data:image\/(jpeg|png|webp|gif);base64,/.test(src);
  }

  function avatarHtml(contact, extraClass) {
    const cls = extraClass ? ' ' + extraClass : '';
    if (isSafePhoto(contact.photo)) {
      return `<img class="avatar${cls}" src="${escapeHtml(contact.photo)}" alt="${escapeHtml(contact.name)}">`;
    }
    return `<span class="avatar avatar-c${colorIndex(contact.name)}${cls}" aria-hidden="true">${escapeHtml(initials(contact.name))}</span>`;
  }

  function sortedContacts() {
    return [...contacts].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  }

  function matchesSearch(contact, term) {
    if (!term) return true;
    const t = term.toLowerCase();
    const digits = term.replace(/\D/g, '');
    return (
      contact.name.toLowerCase().includes(t) ||
      (contact.email || '').toLowerCase().includes(t) ||
      contact.phone.toLowerCase().includes(t) ||
      (digits !== '' && contact.phone.replace(/\D/g, '').includes(digits))
    );
  }

  function visibleContacts() {
    let list = sortedContacts();
    if (currentView === 'favorites') list = list.filter((c) => c.favorite);
    if (currentView === 'emergency') list = list.filter((c) => c.emergency);
    const term = searchTerm.trim();
    return list.filter((c) => matchesSearch(c, term));
  }

  /*  Rendering  */
  function contactCardHtml(c) {
    const id = escapeHtml(c.id);
    const name = escapeHtml(c.name);

    const emailButton = c.email
      ? `<a class="action-btn action-mail" href="mailto:${escapeHtml(c.email)}" title="Send email" aria-label="Email ${name}"><i class="fa-solid fa-envelope"></i></a>`
      : `<span class="action-btn action-mail disabled" title="No email saved" aria-disabled="true"><i class="fa-solid fa-envelope"></i></span>`;

    return `
      <div class="col-md-6">
        <article class="contact-card">
          <div class="contact-body d-flex align-items-start gap-3">
            ${avatarHtml(c)}
            <div class="contact-info">
              <h3 class="contact-name">${name}</h3>
              <div class="contact-line"><i class="fa-solid fa-phone"></i><span>${escapeHtml(c.phone)}</span></div>
              ${c.email ? `<div class="contact-line"><i class="fa-solid fa-envelope"></i><span>${escapeHtml(c.email)}</span></div>` : ''}
              ${c.address ? `<div class="contact-line"><i class="fa-solid fa-location-dot"></i><span>${escapeHtml(c.address)}</span></div>` : ''}
              ${c.group || c.emergency ? `
                <div class="d-flex flex-wrap gap-2 mt-2">
                  ${c.group ? `<span class="tag tag-group">${escapeHtml(c.group)}</span>` : ''}
                  ${c.emergency ? '<span class="tag tag-emergency"><i class="fa-solid fa-triangle-exclamation"></i> Emergency</span>' : ''}
                </div>` : ''}
            </div>
          </div>

          <div class="contact-actions">
            <a class="action-btn action-call" href="${escapeHtml(telHref(c.phone))}" title="Call" aria-label="Call ${name}"><i class="fa-solid fa-phone"></i></a>
            ${emailButton}
            <span class="spacer"></span>
            <button type="button" class="action-btn action-fav ${c.favorite ? 'active' : ''}" data-action="favorite" data-id="${id}"
                    title="${c.favorite ? 'Remove from favorites' : 'Add to favorites'}"
                    aria-label="${c.favorite ? 'Remove from favorites' : 'Add to favorites'}" aria-pressed="${c.favorite ? 'true' : 'false'}">
              <i class="fa-solid fa-star"></i>
            </button>
            <button type="button" class="action-btn action-edit" data-action="edit" data-id="${id}" title="Edit" aria-label="Edit ${name}">
              <i class="fa-solid fa-pen"></i>
            </button>
            <button type="button" class="action-btn action-delete" data-action="delete" data-id="${id}" title="Delete" aria-label="Delete ${name}">
              <i class="fa-solid fa-trash"></i>
            </button>
          </div>
        </article>
      </div>`;
  }

  function miniItemHtml(c) {
    return `
      <li class="mini-item">
        ${avatarHtml(c, 'avatar-sm')}
        <div class="mini-info">
          <div class="mini-name">${escapeHtml(c.name)}</div>
          <div class="mini-phone">${escapeHtml(c.phone)}</div>
        </div>
        <a class="action-btn action-call" href="${escapeHtml(telHref(c.phone))}" title="Call" aria-label="Call ${escapeHtml(c.name)}"><i class="fa-solid fa-phone"></i></a>
      </li>`;
  }

  function emptyStateHtml(hasSearch) {
    let icon = 'fa-user-plus';
    let title = 'No contacts yet';
    let text = 'Add your first contact to get started.';
    let button = true;

    if (hasSearch) {
      icon = 'fa-magnifying-glass';
      title = 'No contacts found';
      text = 'Try a different name, phone number or email.';
      button = false;
    } else if (currentView === 'favorites') {
      icon = 'fa-star';
      title = 'No favorites yet';
      text = 'Tap the star on a contact to add it here.';
      button = false;
    } else if (currentView === 'emergency') {
      icon = 'fa-triangle-exclamation';
      title = 'No emergency contacts';
      text = 'Mark a contact as Emergency to see it here.';
      button = false;
    }

    return `
      <div class="empty-icon"><i class="fa-solid ${icon}"></i></div>
      <h3 class="empty-title">${title}</h3>
      <p class="empty-text">${text}</p>
      ${button ? '<button type="button" class="btn btn-gradient" data-action="add"><i class="fa-solid fa-plus me-2"></i>Add Contact</button>' : ''}`;
  }

  function render() {
    const sorted = sortedContacts();
    const favorites = sorted.filter((c) => c.favorite);
    const emergency = sorted.filter((c) => c.emergency);

    // Stats
    els.totalCount.textContent = contacts.length;
    els.favoritesCount.textContent = favorites.length;
    els.emergencyCount.textContent = emergency.length;

    document.querySelectorAll('.stat-card').forEach((card) => {
      const active = card.dataset.view === currentView;
      card.classList.toggle('active', active);
      card.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    // Section heading
    els.sectionTitle.textContent = VIEWS[currentView].title;
    els.sectionSubtitle.textContent = VIEWS[currentView].subtitle;

    // Main list
    const list = visibleContacts();
    els.contactsList.innerHTML = list.map(contactCardHtml).join('');

    if (list.length === 0) {
      els.emptyState.innerHTML = emptyStateHtml(searchTerm.trim() !== '' && contacts.length > 0);
      els.emptyState.classList.remove('d-none');
    } else {
      els.emptyState.classList.add('d-none');
      els.emptyState.innerHTML = '';
    }

    // Sidebar
    els.favoritesList.innerHTML = favorites.length
      ? favorites.map(miniItemHtml).join('')
      : '<li class="mini-empty">No favorites yet</li>';

    els.emergencyList.innerHTML = emergency.length
      ? emergency.map(miniItemHtml).join('')
      : '<li class="mini-empty">No emergency contacts</li>';
  }

  /*  Modal */
  function updatePhotoPreview() {
    els.photoPreview.textContent = '';
    if (photoData) {
      const img = document.createElement('img');
      img.src = photoData;
      img.alt = 'Contact photo preview';
      els.photoPreview.appendChild(img);
    } else {
      const icon = document.createElement('i');
      icon.className = 'fa-solid fa-user';
      els.photoPreview.appendChild(icon);
    }
  }

  function resetForm() {
    els.form.reset();
    els.form.querySelectorAll('.is-invalid, .is-valid').forEach((el) => el.classList.remove('is-invalid', 'is-valid'));
    els.phone.parentElement.querySelector('.invalid-feedback').textContent = 'Please enter a valid Egyptian phone number';
    photoData = '';
    editingId = null;
    submitted = false;
    els.modalTitle.textContent = 'Add New Contact';
    els.saveBtn.textContent = 'Save Contact';
    updatePhotoPreview();
  }

  function openModal(contact) {
    resetForm();

    if (contact) {
      editingId = contact.id;
      els.modalTitle.textContent = 'Edit Contact';
      els.saveBtn.textContent = 'Update Contact';
      els.name.value = contact.name;
      els.phone.value = contact.phone;
      els.email.value = contact.email || '';
      els.address.value = contact.address || '';
      els.group.value = contact.group || '';
      els.notes.value = contact.notes || '';
      els.favorite.checked = !!contact.favorite;
      els.emergency.checked = !!contact.emergency;
      photoData = isSafePhoto(contact.photo) ? contact.photo : '';
      updatePhotoPreview();
    }

    contactModal.show();
  }

  els.modal.addEventListener('shown.bs.modal', () => els.name.focus());

  els.modal.addEventListener('hidden.bs.modal', () => {
    resetForm();
    if (pendingAfterHide) {
      const run = pendingAfterHide;
      pendingAfterHide = null;
      run();
    }
  });

  /*  Photo upload  */
  els.photoInput.addEventListener('change', () => {
    const file = els.photoInput.files[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      Swal.fire({ icon: 'error', title: 'Invalid file', text: 'Please choose an image file.' });
      els.photoInput.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        // Crop to a centered square and shrink so it fits comfortably in localStorage
        const size = 160;
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        canvas.getContext('2d').drawImage(img, sx, sy, side, side, 0, 0, size, size);
        photoData = canvas.toDataURL('image/jpeg', 0.8);
        updatePhotoPreview();
      };
      img.onerror = () => {
        Swal.fire({ icon: 'error', title: 'Invalid image', text: 'This image could not be read.' });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    els.photoInput.value = '';
  });

  /*  Validation  */
  function setValidity(input, valid, message) {
    input.classList.toggle('is-invalid', !valid);
    input.classList.toggle('is-valid', valid && input.value.trim() !== '');
    if (!valid && message) {
      const feedback = input.parentElement.querySelector('.invalid-feedback');
      if (feedback) feedback.textContent = message;
    }
    return valid;
  }

  function validateName() {
    const value = els.name.value.trim().replace(/\s+/g, ' ');
    return setValidity(els.name, NAME_REGEX.test(value));
  }

  function validatePhone() {
    const cleaned = cleanPhone(els.phone.value.trim());

    if (!PHONE_REGEX.test(cleaned)) {
      return setValidity(els.phone, false, 'Please enter a valid Egyptian phone number');
    }

    const duplicate = contacts.some((c) => c.id !== editingId && phoneKey(c.phone) === phoneKey(cleaned));
    if (duplicate) {
      return setValidity(els.phone, false, 'This phone number is already saved for another contact');
    }

    return setValidity(els.phone, true);
  }

  function validateEmail() {
    const value = els.email.value.trim();
    if (value === '') {
      els.email.classList.remove('is-invalid', 'is-valid');
      return true;
    }
    return setValidity(els.email, EMAIL_REGEX.test(value));
  }

  function validateForm() {
    // Run every check so all errors show at once
    const results = [validateName(), validatePhone(), validateEmail()];
    return results.every(Boolean);
  }

  // Live validation once the user has tried to submit
  els.name.addEventListener('input', () => submitted && validateName());
  els.phone.addEventListener('input', () => submitted && validatePhone());
  els.email.addEventListener('input', () => submitted && validateEmail());

  /*  Save (add / update) */
  els.form.addEventListener('submit', (event) => {
    event.preventDefault();
    submitted = true;

    if (!validateForm()) {
      const firstInvalid = els.form.querySelector('.is-invalid');
      if (firstInvalid) firstInvalid.focus();
      return;
    }

    const data = {
      name: els.name.value.trim().replace(/\s+/g, ' '),
      phone: cleanPhone(els.phone.value.trim()),
      email: els.email.value.trim(),
      address: els.address.value.trim(),
      group: els.group.value,
      notes: els.notes.value.trim(),
      favorite: els.favorite.checked,
      emergency: els.emergency.checked,
      photo: photoData
    };

    const isEdit = editingId !== null;

    if (isEdit) {
      contacts = contacts.map((c) => (c.id === editingId ? { ...c, ...data } : c));
    } else {
      contacts.push({ id: createId(), createdAt: Date.now(), ...data });
    }

    if (!saveContacts()) {
      // Roll back the in-memory change if storage failed
      contacts = loadContacts();
      return;
    }

    render();

    pendingAfterHide = () => {
      Swal.fire({
        icon: 'success',
        title: isEdit ? 'Contact updated!' : 'Contact added!',
        text: isEdit
          ? `${data.name} has been updated successfully.`
          : `${data.name} has been added to your contacts.`,
        timer: 1800,
        showConfirmButton: false
      });
    };

    contactModal.hide();
  });

  /* Favorite / Delete */
  function toggleFavorite(id) {
    const contact = contacts.find((c) => c.id === id);
    if (!contact) return;

    contact.favorite = !contact.favorite;
    if (!saveContacts()) {
      contact.favorite = !contact.favorite;
      return;
    }
    render();

    Toast.fire({
      icon: 'success',
      title: contact.favorite ? 'Added to favorites' : 'Removed from favorites'
    });
  }

  async function deleteContact(id) {
    const contact = contacts.find((c) => c.id === id);
    if (!contact) return;

    const result = await Swal.fire({
      title: 'Are you sure?',
      text: `${contact.name} will be permanently deleted.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Yes, delete it!',
      cancelButtonText: 'Cancel',
      reverseButtons: true
    });

    if (!result.isConfirmed) return;

    contacts = contacts.filter((c) => c.id !== id);
    if (!saveContacts()) {
      contacts = loadContacts();
      return;
    }
    render();

    Swal.fire({
      icon: 'success',
      title: 'Deleted!',
      text: 'The contact has been deleted.',
      timer: 1600,
      showConfirmButton: false
    });
  }

  /* Events */
  document.addEventListener('click', (event) => {
    const statCard = event.target.closest('.stat-card');
    if (statCard) {
      currentView = statCard.dataset.view;
      render();
      return;
    }

    const trigger = event.target.closest('[data-action]');
    if (!trigger) return;

    const { action, id } = trigger.dataset;

    if (action === 'add') {
      openModal();
    } else if (action === 'edit') {
      const contact = contacts.find((c) => c.id === id);
      if (contact) openModal(contact);
    } else if (action === 'favorite') {
      toggleFavorite(id);
    } else if (action === 'delete') {
      deleteContact(id);
    }
  });

  els.searchInput.addEventListener('input', () => {
    searchTerm = els.searchInput.value;
    render();
  });

  /* Init */
  render();
})();