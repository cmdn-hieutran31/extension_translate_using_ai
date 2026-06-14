document.addEventListener('DOMContentLoaded', () => {
    renderIcons();

    const cardCountBadge = document.getElementById('cardCount');
    const loadingState = document.getElementById('loadingState');
    const emptyState = document.getElementById('emptyState');
    const noResultsState = document.getElementById('noResultsState');
    const flashcardGrid = document.getElementById('flashcardGrid');
    const toolbar = document.getElementById('toolbar');
    const searchInput = document.getElementById('searchInput');
    const searchClear = document.getElementById('searchClear');
    const pagination = document.getElementById('pagination');
    const prevPageBtn = document.getElementById('prevPageBtn');
    const nextPageBtn = document.getElementById('nextPageBtn');
    const pageIndicator = document.getElementById('pageIndicator');

    const PAGE_SIZE = 12;

    let allCards = [];
    let filteredCards = [];
    let currentPage = 1;
    let searchDebounceTimer = null;
    let currentDueCount = 0;

    // Cross-nav buttons
    document.getElementById('openHistoryBtn')?.addEventListener('click', () => {
        chrome.tabs.create({ url: chrome.runtime.getURL('pages/history/history.html') });
    });
    document.getElementById('openSettingsBtn')?.addEventListener('click', () => {
        chrome.tabs.create({ url: chrome.runtime.getURL('pages/settings/settings.html') });
    });
    document.getElementById('studyModeBtn')?.addEventListener('click', () => {
        // No card due → study every card (proactive review); otherwise study due cards.
        const url = currentDueCount > 0
            ? 'pages/flashcards/study.html'
            : 'pages/flashcards/study.html?mode=all';
        chrome.tabs.create({ url: chrome.runtime.getURL(url) });
    });

    // Load cards from DB
    loadCards();

    async function loadCards() {
        showState('loading');

        chrome.runtime.sendMessage({ action: 'getFlashcards' }, (response) => {
            if (response && response.success) {
                allCards = response.data || [];
                currentPage = 1;
                applyFilterAndRender();
                updateStudyBadge();
            } else {
                console.error('Failed to load flashcards:', response?.error);
                allCards = [];
                applyFilterAndRender();
            }
        });
    }

    function updateStudyBadge() {
        const studyBtn = document.getElementById('studyModeBtn');
        const dueBadge = document.getElementById('dueBadge');
        if (!studyBtn || !dueBadge) return;
        const nowIso = new Date().toISOString();
        currentDueCount = allCards.filter(c => (c.nextReviewAt || c.createdAt) <= nowIso).length;

        // Hide the button only when there are no cards at all to study.
        if (allCards.length === 0) {
            studyBtn.style.display = 'none';
            return;
        }
        studyBtn.style.display = 'inline-flex';

        if (currentDueCount > 0) {
            // Cards are due → show the count and prompt to review them.
            dueBadge.style.display = '';
            dueBadge.textContent = currentDueCount;
            studyBtn.title = `${currentDueCount} thẻ đến hạn ôn`;
        } else {
            // Nothing due → offer proactive review of all cards.
            dueBadge.style.display = 'none';
            studyBtn.title = 'Ôn lại tất cả';
        }
    }

    function getHostnameOrEmpty(str) {
        if (!str) return '';
        try { return new URL(str).hostname; } catch { return ''; }
    }

    function applyFilterAndRender() {
        const query = (searchInput.value || '').trim().toLowerCase();

        if (!query) {
            filteredCards = allCards;
        } else {
            filteredCards = allCards.filter((c) => {
                const word = (c.word || '').toLowerCase();
                const translation = (c.translation || '').toLowerCase();
                const example = (c.example || '').toLowerCase();
                const ctx = (c.context || '').toLowerCase();
                const host = getHostnameOrEmpty(c.context).toLowerCase();
                return word.includes(query)
                    || translation.includes(query)
                    || example.includes(query)
                    || ctx.includes(query)
                    || host.includes(query);
            });
        }

        const totalPages = Math.max(1, Math.ceil(filteredCards.length / PAGE_SIZE));
        if (currentPage > totalPages) currentPage = totalPages;
        if (currentPage < 1) currentPage = 1;

        updateCountBadge();

        // Decide which state to show
        if (allCards.length === 0) {
            toolbar.style.display = 'none';
            pagination.style.display = 'none';
            showState('empty');
            return;
        }

        toolbar.style.display = 'flex';

        if (filteredCards.length === 0) {
            pagination.style.display = 'none';
            showState('noResults');
            return;
        }

        const start = (currentPage - 1) * PAGE_SIZE;
        const pageItems = filteredCards.slice(start, start + PAGE_SIZE);
        renderCards(pageItems);

        // Pagination UI — always show when there's data
        pagination.style.display = 'flex';
        pageIndicator.textContent = `Page ${currentPage} / ${totalPages}`;
        prevPageBtn.disabled = currentPage === 1;
        nextPageBtn.disabled = currentPage === totalPages;
    }

    function updateCountBadge() {
        const total = allCards.length;
        const shown = filteredCards.length;
        const isFiltered = shown !== total;
        if (isFiltered) {
            cardCountBadge.textContent = `${shown} of ${total}`;
        } else {
            cardCountBadge.textContent = `${total} card${total !== 1 ? 's' : ''}`;
        }
    }

    function buildDictionaryHtml(dictionary) {
        if (!dictionary || dictionary.length === 0) return '';
        let html = '';
        dictionary.forEach((group) => {
            html += `<div class="lp-dict-group">
                <div class="lp-dict-type">${escapeHtml(group.type)}</div>`;
            group.meanings.forEach((item) => {
                const related =
                    item.related && item.related.length > 0
                        ? `<span class="lp-dict-related">${escapeHtml(item.related.slice(0, 3).join(', '))}</span>`
                        : '';
                html += `<div class="lp-dict-item">
                    <span class="lp-dict-badge">${escapeHtml(item.word)}</span>${related}
                </div>`;
            });
            html += `</div>`;
        });
        return `<div class="lp-dict">${html}</div>`;
    }

    function renderCards(cardsToRender) {
        flashcardGrid.innerHTML = '';
        const fragment = document.createDocumentFragment();

        cardsToRender.forEach((card) => {
            const wrapper = document.createElement('div');
            wrapper.className = 'lp-fc-card-wrap';

            // Format context string
            let contextHtml = '';
            if (card.context) {
                try {
                    const host = new URL(card.context).hostname;
                    contextHtml = `<div class="lp-fc-context" title="Source: ${escapeHtml(card.context)}"><span data-icon="globe" data-icon-size="12"></span>${escapeHtml(host)}</div>`;
                } catch (e) {
                    contextHtml = `<div class="lp-fc-context">${escapeHtml(card.context)}</div>`;
                }
            }

            // Format example sentence
            let exampleHtml = '';
            const exampleText = card.example || '';
            const escapedExample = escapeHtml(exampleText);
            const escapedWord = escapeHtml(card.word);
            const highlighted = (escapedExample && escapedExample.length > escapedWord.length)
                ? escapedExample.replace(new RegExp(`(${escapeRegex(escapedWord)})`, 'gi'), '<strong>$1</strong>')
                : escapedExample;

            exampleHtml = `
                <div class="lp-fc-example">
                    <div class="lp-fc-example-view">
                        <div class="lp-fc-example-text">${highlighted ? `"${highlighted}"` : '<span class="lp-fc-no-example">No example provided</span>'}</div>
                        <button class="lp-fc-edit-btn" title="Edit example" data-icon="edit-3" data-icon-size="14"></button>
                    </div>
                    <div class="lp-fc-example-edit" style="display: none;">
                        <textarea class="lp-input lp-fc-example-input" placeholder="Enter your example here...">${escapeHtml(exampleText)}</textarea>
                        <div class="lp-fc-edit-actions">
                            <button class="lp-btn-primary lp-fc-edit-save">Save</button>
                            <button class="lp-btn-ghost">Cancel</button>
                        </div>
                    </div>
                </div>`;

            // Dictionary drawer
            const hasDictionary = card.dictionary && card.dictionary.length > 0;
            const dictContent = buildDictionaryHtml(card.dictionary);
            const dictDrawerHtml = hasDictionary
                ? `
                <div class="lp-fc-dict-drawer" data-open="false">
                    <div class="lp-fc-dict-handle" title="Click to view dictionary">
                        <span class="lp-fc-dict-chevron" data-icon="chevron-down" data-icon-size="14"></span>
                        <span class="lp-fc-dict-label">Dictionary</span>
                    </div>
                    <div class="lp-fc-dict-panel">
                        <div class="lp-fc-dict-panel-inner">${dictContent}</div>
                    </div>
                </div>`
                : '';

            wrapper.innerHTML = `
                <div class="lp-fc-card">
                    <div class="lp-fc-card-inner">
                        <!-- Front Side (Word) -->
                        <div class="lp-fc-front">
                            <div class="lp-fc-actions is-right">
                                <button class="lp-fc-action speak" title="Listen" data-speak="${escapeHtml(card.word)}" data-icon="volume" data-icon-size="15"></button>
                            </div>
                            <div class="lp-fc-word">${escapeHtml(card.word)}</div>
                            ${exampleHtml}
                            ${contextHtml}
                            <div class="lp-fc-flip-hint">Click to flip ⤵</div>
                        </div>

                        <!-- Back Side (Translation) -->
                        <div class="lp-fc-back">
                            <div class="lp-fc-actions is-left">
                                <button class="lp-fc-action is-danger delete" title="Delete Card" data-id="${escapeHtml(card.id)}" data-icon="trash" data-icon-size="15"></button>
                            </div>
                            <div class="lp-fc-translation">${escapeHtml(card.translation)}</div>
                            <div class="lp-fc-flip-hint">Click to flip ⤴</div>
                        </div>
                    </div>
                </div>
                ${dictDrawerHtml}
            `;

            renderIcons(wrapper);

            const cardEl = wrapper.querySelector('.lp-fc-card');

            // Flip Logic
            cardEl.addEventListener('click', (e) => {
                // Don't flip if clicking on a button or inside the edit container
                if (e.target.closest('button') || e.target.closest('.lp-fc-example-edit')) return;
                cardEl.classList.toggle('is-flipped');
            });

            // Speak Logic
            const speakBtn = wrapper.querySelector('.speak');
            if (speakBtn) {
                speakBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    speakWord(speakBtn.getAttribute('data-speak'));
                });
            }

            // Delete Logic
            const deleteBtn = wrapper.querySelector('.delete');
            if (deleteBtn) {
                deleteBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    deleteCard(card.id, wrapper);
                });
            }

            // Edit Example Logic
            const editBtn = wrapper.querySelector('.lp-fc-edit-btn');
            const saveBtn = wrapper.querySelector('.lp-fc-edit-save');
            const cancelBtn = wrapper.querySelector('.lp-fc-edit-actions .lp-btn-ghost');
            const viewDiv = wrapper.querySelector('.lp-fc-example-view');
            const editDiv = wrapper.querySelector('.lp-fc-example-edit');
            const textarea = wrapper.querySelector('.lp-fc-example-input');
            const exampleDisplay = wrapper.querySelector('.lp-fc-example-text');

            if (editBtn) {
                editBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    viewDiv.style.display = 'none';
                    editDiv.style.display = 'block';
                    textarea.focus();
                });
            }

            if (cancelBtn) {
                cancelBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    textarea.value = card.example || '';
                    viewDiv.style.display = 'flex';
                    editDiv.style.display = 'none';
                });
            }

            if (saveBtn) {
                saveBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const newExample = textarea.value.trim();
                    
                    chrome.runtime.sendMessage({
                        action: 'updateFlashcard',
                        id: card.id,
                        data: { example: newExample }
                    }, (response) => {
                        if (response && response.success) {
                            card.example = newExample;
                            const escapedNewExample = escapeHtml(newExample);
                            const escapedCardWord = escapeHtml(card.word);
                            const regex = new RegExp(`(${escapeRegex(escapedCardWord)})`, 'gi');
                            const newHighlighted = escapedNewExample.replace(regex, '<strong>$1</strong>');
                            exampleDisplay.innerHTML = escapedNewExample ? `"${newHighlighted}"` : '<span class="lp-fc-no-example">No example provided</span>';
                            
                            viewDiv.style.display = 'flex';
                            editDiv.style.display = 'none';
                        } else {
                            alert('Error updating example');
                        }
                    });
                });
            }

            // Dictionary Drawer Toggle Logic
            if (hasDictionary) {
                const drawer = wrapper.querySelector('.lp-fc-dict-drawer');
                const handle = wrapper.querySelector('.lp-fc-dict-handle');

                // Click on handle to open/close
                handle.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const isOpen = drawer.dataset.open === 'true';
                    drawer.dataset.open = !isOpen;
                });

                // Swipe up gesture on card to open drawer
                let touchStartY = 0;
                cardEl.addEventListener(
                    'touchstart',
                    (e) => {
                        touchStartY = e.touches[0].clientY;
                    },
                    { passive: true }
                );
                cardEl.addEventListener(
                    'touchend',
                    (e) => {
                        const deltaY = touchStartY - e.changedTouches[0].clientY;
                        if (deltaY > 40) {
                            // Swipe up 40px
                            drawer.dataset.open = 'true';
                        } else if (deltaY < -40) {
                            // Swipe down
                            drawer.dataset.open = 'false';
                        }
                    },
                    { passive: true }
                );
            }

            fragment.appendChild(wrapper);
        });

        flashcardGrid.appendChild(fragment);
        showState('grid');
    }

    function deleteCard(id, element) {
        if (
            !confirm(
                'Are you sure you want to delete this word from your flashcards?'
            )
        )
            return;

        chrome.runtime.sendMessage(
            { action: 'deleteFlashcard', id: id },
            (response) => {
                if (response && response.success) {
                    element.style.transform = 'scale(0)';
                    element.style.opacity = '0';
                    element.style.transition = 'all 0.3s ease';
                    setTimeout(() => {
                        allCards = allCards.filter((c) => c.id !== id);
                        applyFilterAndRender();
                    }, 300);
                } else {
                    alert('Error deleting flashcard');
                }
            }
        );
    }

    function speakWord(text) {
        if (!window.speechSynthesis) return;
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'en-US';
        window.speechSynthesis.speak(utterance);
    }

    function showState(state) {
        loadingState.style.display = 'none';
        emptyState.style.display = 'none';
        noResultsState.style.display = 'none';
        flashcardGrid.style.display = 'none';

        if (state === 'loading') loadingState.style.display = 'flex';
        else if (state === 'empty') emptyState.style.display = 'flex';
        else if (state === 'noResults') noResultsState.style.display = 'flex';
        else if (state === 'grid') flashcardGrid.style.display = 'grid';
    }

    // Search input
    searchInput.addEventListener('input', () => {
        searchClear.style.display = searchInput.value ? 'flex' : 'none';
        clearTimeout(searchDebounceTimer);
        searchDebounceTimer = setTimeout(() => {
            currentPage = 1;
            applyFilterAndRender();
        }, 200);
    });

    searchClear.addEventListener('click', () => {
        searchInput.value = '';
        searchClear.style.display = 'none';
        currentPage = 1;
        applyFilterAndRender();
        searchInput.focus();
    });

    // Pagination buttons
    prevPageBtn.addEventListener('click', () => {
        if (currentPage > 1) {
            currentPage--;
            applyFilterAndRender();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    });

    nextPageBtn.addEventListener('click', () => {
        const totalPages = Math.max(1, Math.ceil(filteredCards.length / PAGE_SIZE));
        if (currentPage < totalPages) {
            currentPage++;
            applyFilterAndRender();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    });

    function escapeHtml(str) {
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function escapeRegex(string) {
        return string.replace(/[/\-\\^$*+?.()|[\]{}]/g, '\\$&');
    }

    // ========== Theme Initialization ==========
    const themeToggleBtn = document.getElementById('themeToggleBtn');
    const themeIcon = document.getElementById('themeIcon');

    function applyTheme(theme) {
        if (theme === 'dark') {
            document.documentElement.setAttribute('data-theme', 'dark');
            setIcon(themeIcon, 'sun', { size: 16 });
        } else {
            document.documentElement.removeAttribute('data-theme');
            setIcon(themeIcon, 'moon', { size: 16 });
        }
    }

    // Load initial theme (light is default)
    chrome.storage.local.get(['globalTheme'], (data) => {
        applyTheme(data.globalTheme === 'dark' ? 'dark' : 'light');
    });

    // Toggle button click
    if (themeToggleBtn) {
        themeToggleBtn.addEventListener('click', () => {
            const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
            const newTheme = isDark ? 'light' : 'dark';
            chrome.storage.local.set({ globalTheme: newTheme });
            applyTheme(newTheme); // Apply locally IMMEDIATELY
        });
    }

    // Listen for global theme changes across tabs
    chrome.storage.onChanged.addListener((changes) => {
        if (changes.globalTheme) {
            applyTheme(changes.globalTheme.newValue === 'dark' ? 'dark' : 'light');
        }
    });

});
