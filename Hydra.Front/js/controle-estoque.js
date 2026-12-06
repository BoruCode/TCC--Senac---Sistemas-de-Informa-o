(function () {
    'use strict';

    /* ================= Mock data ================= */
    const CATALOG = {
        'Utilidades': [
            ['Balde Plástico 10L', 'Uso doméstico e industrial'],
            ['Vassoura de Piaçava', 'Cabo de madeira 1,20m'],
            ['Rodo Duplo 40cm', 'Base emborrachada'],
            ['Lixeira com Pedal 20L', 'Aço inox escovado'],
            ['Mangueira de Jardim 15m', 'Reforçada com engate'],
            ['Varal Retrátil', 'Fixação em parede'],
        ],
        'Limpeza': [
            ['Detergente Neutro 500ml', 'Concentrado, uso geral'],
            ['Água Sanitária 1L', 'Alvejante clorado'],
            ['Sabão em Pó 1kg', 'Ação removedora de manchas'],
            ['Desinfetante Lavanda 2L', 'Fragrância prolongada'],
            ['Esponja Multiuso (kit 3un)', 'Dupla face'],
            ['Álcool 70% 1L', 'Antisséptico'],
        ],
        'Alimentos': [
            ['Arroz Integral 1kg', 'Tipo 1, grãos longos'],
            ['Feijão Carioca 1kg', 'Safra atual'],
            ['Óleo de Soja 900ml', 'Garrafa PET'],
            ['Café Torrado 500g', 'Moagem fina'],
            ['Açúcar Refinado 1kg', 'Embalagem lacrada'],
            ['Macarrão Espaguete 500g', 'Sêmola de trigo'],
        ],
        'Eletrônicos': [
            ['Lâmpada LED 9W', 'Luz branca 6500K'],
            ['Pilha Alcalina AA (par)', 'Duração estendida'],
            ['Carregador USB-C 20W', 'Entrada bivolt'],
            ['Extensão Elétrica 3m', '3 tomadas'],
            ['Fita Isolante 10m', 'Uso profissional'],
            ['Adaptador Multiplug', '4 saídas'],
        ],
        'Papelaria': [
            ['Caderno Universitário 96fl', 'Capa dura'],
            ['Caneta Esferográfica (kit 10un)', 'Ponta 1.0mm'],
            ['Papel Sulfite A4 (500fl)', '75g/m²'],
            ['Pasta Catálogo 50 envelopes', 'Ofício'],
            ['Grampeador Médio', 'Capacidade 20 folhas'],
            ['Post-it Colorido', 'Bloco 100 folhas'],
        ],
        'Bebidas': [
            ['Água Mineral 500ml (fardo)', '12 unidades'],
            ['Refrigerante Cola 2L', 'Retornável'],
            ['Suco de Uva Integral 1L', 'Sem conservantes'],
            ['Café Solúvel 200g', 'Vidro'],
            ['Chá Verde (caixa 20un)', 'Sachês individuais'],
            ['Energético 250ml', 'Lata'],
        ],
    };

    // Categorias cujos itens possuem data de validade (perecíveis).
    // Eletrônicos e Papelaria não vencem, então ficam sem essa informação.
    const PERISHABLE_CATEGORIES = ['Alimentos', 'Bebidas', 'Limpeza'];

    function addDays(date, days) {
        const d = new Date(date);
        d.setDate(d.getDate() + days);
        return d;
    }

    function toIsoDate(date) {
        return date.toISOString().slice(0, 10);
    }

    function seedProducts() {
        const list = [];
        let seq = 1;
        Object.keys(CATALOG).forEach((category) => {
            CATALOG[category].forEach(([name, desc]) => {
                // pseudo-aleatório determinístico baseado no índice, para um resultado plausível
                const r = (seq * 37) % 100;
                const minStock = 10 + (seq % 4) * 5;
                let quantity;
                if (r < 18) quantity = Math.max(0, Math.round(minStock * 0.25));
                else if (r < 40) quantity = Math.round(minStock * 0.7);
                else quantity = minStock + 10 + (seq % 6) * 8;
                const price = 6 + ((seq * 13) % 90) + 0.9;

                // Data de validade determinística: alguns itens já vencidos,
                // outros vencendo em breve, a maioria dentro da validade.
                let validade = null;
                if (PERISHABLE_CATEGORIES.includes(category)) {
                    const offsetDays = ((seq * 53) % 150) - 20;
                    validade = toIsoDate(addDays(new Date(), offsetDays));
                }

                list.push({
                    id: seq,
                    name,
                    desc,
                    category,
                    quantity,
                    minStock,
                    price: Math.round(price * 100) / 100,
                    validade,
                });
                seq++;
            });
        });
        return list;
    }

    /* Converte o formato retornado pela API (produtos.* do schema.sql)
       para o formato usado pelas funções de renderização desta tela. */
    function mapApiProduct(p) {
        return {
            id: p.id_produto,
            name: p.nome,
            desc: p.descricao || '',
            category: p.categoria,
            quantity: Number(p.quantidade),
            minStock: Number(p.estoque_minimo),
            price: p.preco_venda !== null ? Number(p.preco_venda) : null,
            costPrice: p.preco_custo !== null ? Number(p.preco_custo) : 0,
            barcode: p.codigo_barras || '',
            unit: p.unidade,
            lote: p.lote || null,
            validade: p.validade,
            status: p.status,
        };
    }

    let products = [];
    // true quando os produtos vieram da API real (usuário autenticado);
    // false enquanto a tela mostra o catálogo de demonstração (visitante).
    let usingRealApi = false;
    // Perfil do usuário autenticado (null para o visitante da demo pública).
    // RN04: só o Administrador pode alterar preços de produtos.
    // Permissoes do usuario autenticado (vazio para o visitante da demo).
    let usuarioPermissoes = [];

    /* ================= State ================= */
    const state = {
        search: '',
        category: '',
        status: '',
        validade: '',
        page: 1,
        pageSize: 15,
    };

    /* ================= Helpers ================= */
    /* Faixa, em relação ao estoque mínimo, em que o produto ainda está
       acima do mínimo mas perto o suficiente para merecer aviso. */

    function getStatus(product) {
        // RN03: produto com vendas é inativado em vez de excluído. Ele segue
        // na lista (o histórico continua apontando para ele), mas não pode
        // aparecer como "Em estoque": não está à venda.
        if (product.status === 'inativo') return 'Inativo';
        // Regra única do sistema (api.js), a mesma do Relatório.
        return window.HYDRA_SITUACAO_ROTULOS[window.hydraSituacaoEstoque(product.quantity, product.minStock)];
    }

    /* "Esgotado" divide o vermelho com "Crítico": são os dois estados que
       exigem reposição, e inventar uma terceira cor só diluiria o alerta. */
    function statusBadgeClass(status) {
        if (status === 'Esgotado' || status === 'Crítico') return 'hydro-badge-critical';
        if (status === 'Baixo') return 'hydro-badge-low';
        if (status === 'Atenção') return 'hydro-badge-attention';
        if (status === 'Inativo') return 'hydro-badge-neutral';
        return 'hydro-badge-ok';
    }

    const EXPIRY_WARNING_DAYS = 30;

    function getExpiryStatus(product) {
        if (!product.validade) return null;
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const expiry = new Date(`${product.validade}T00:00:00`);
        const diffDays = Math.round((expiry - today) / 86400000);
        if (diffDays < 0) return 'Vencido';
        if (diffDays <= EXPIRY_WARNING_DAYS) return 'Vence em breve';
        return 'Válido';
    }

    function expiryBadgeClass(status) {
        if (status === 'Vencido') return 'hydro-badge-critical';
        if (status === 'Vence em breve') return 'hydro-badge-low';
        return 'hydro-badge-ok';
    }

    function formatDate(isoDate) {
        if (!isoDate) return '';
        const [y, m, d] = isoDate.split('-');
        return `${d}/${m}/${y}`;
    }

    /* Data de hoje em YYYY-MM-DD no fuso local. toISOString() não serve
       aqui: é UTC, então em UTC-3 depois das 21h devolveria o dia seguinte
       e recusaria um produto que vence hoje. (O toIsoDate acima é só para
       as datas do catálogo de demonstração.) */
    function todayIso() {
        return isoLocal(new Date());
    }

    /** Data em YYYY-MM-DD no fuso local (ver o comentário de todayIso). */
    function isoLocal(d) {
        const mes = String(d.getMonth() + 1).padStart(2, '0');
        const dia = String(d.getDate()).padStart(2, '0');
        return `${d.getFullYear()}-${mes}-${dia}`;
    }

    /* Perecíveis sem lote do fornecedor (hortifrúti, pão, carne): na
       entrada, o lote vem preenchido com a data de recebimento e a validade
       com um prazo típico da categoria. São só sugestões — a pessoa confere
       e muda o que precisar antes de finalizar. Chave = categoria em
       minúsculas e sem acento. */
    const VALIDADE_SUGERIDA_DIAS = { hortifruti: 7, padaria: 3, acougue: 3 };

    function chaveCategoria(categoria) {
        return String(categoria || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
    }

    /** { lote, validade } sugeridos para a entrada, ou null se a categoria não é perecível. */
    function sugestaoDeLote(produto) {
        const dias = VALIDADE_SUGERIDA_DIAS[chaveCategoria(produto.category)];
        if (!dias) return null;
        const hoje = new Date();
        const validade = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + dias);
        return { lote: `REC-${todayIso().replace(/-/g, '')}`, validade: isoLocal(validade), dias };
    }

    /* Mesma normalização do cadastro (produtos.js): colapsa espaços, corta
       no tamanho da coluna e reaproveita a grafia de uma categoria já usada
       na loja, para "bebidas" e " Bebidas " não virarem duas opções no
       filtro. Duplicada de propósito — o projeto não tem bundler e cada
       tela carrega seu próprio script. */
    function normalizeCategory(value, existing) {
        const cleaned = String(value || '').replace(/\s+/g, ' ').trim().slice(0, 60);
        if (!cleaned) return '';
        const hit = (existing || []).find(
            (c) => c.toLocaleLowerCase('pt-BR') === cleaned.toLocaleLowerCase('pt-BR')
        );
        return hit || cleaned.charAt(0).toLocaleUpperCase('pt-BR') + cleaned.slice(1);
    }

    // Formata "YYYY-MM-DD HH:MM:SS" (retorno do MySQL) como "DD/MM/AAAA HH:MM".
    function formatDateTime(datetime) {
        const [datePart, timePart] = String(datetime).split(' ');
        const [y, m, d] = datePart.split('-');
        const hm = (timePart || '').slice(0, 5);
        return `${d}/${m}/${y}${hm ? ' ' + hm : ''}`;
    }

    /* A coluna "quantidade" é DECIMAL(10,3) no banco, então o MySQL devolve
       "20.000" para 20 unidades. Normaliza para o padrão pt-BR, descartando
       casas decimais vazias, e acrescenta a unidade do produto. */
    function formatQuantity(value, unit) {
        const n = Number(value);
        if (!Number.isFinite(n)) return String(value);
        return window.hydraFormatarQuantidade(n, unit);
    }

    function formatCurrency(value) {
        if (value === null || value === undefined) return '—';
        return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    }

    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    /* Esgotado e Crítico no topo: a tela abre mostrando o que precisa de
       reposição, em vez da ordem alfabética. */
    const URGENCIA = { 'Esgotado': 0, 'Crítico': 1, 'Baixo': 2, 'Atenção': 3, 'Em estoque': 4, 'Inativo': 5 };

    function getFilteredProducts() {
        return products.filter((p) => {
            const status = getStatus(p);
            const matchesSearch = !state.search || p.name.toLowerCase().includes(state.search);
            const matchesCategory = !state.category || p.category === state.category;
            const matchesStatus = !state.status || status === state.status;
            // "Não vence" = produto sem data de validade (QA 010).
            const statusValidade = getExpiryStatus(p) || 'Não vence';
            const matchesValidade = !state.validade || statusValidade === state.validade;
            return matchesSearch && matchesCategory && matchesStatus && matchesValidade;
        }).sort((a, b) =>
            (URGENCIA[getStatus(a)] ?? 9) - (URGENCIA[getStatus(b)] ?? 9)
            || a.name.localeCompare(b.name, 'pt-BR'));
    }

    /* ================= Rendering: filters (category options) ================= */
    function renderCategoryOptions() {
        const select = document.getElementById('hydroFilterCategoria');
        const current = select.value;
        const categories = Array.from(new Set(products.map((p) => p.category))).sort();
        select.innerHTML =
            '<option value="">Todas as categorias</option>' +
            categories.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
        select.value = current;
    }

    /* ================= Rendering: table ================= */
    function renderTable() {
        const filtered = getFilteredProducts();
        const totalItems = filtered.length;
        const totalPages = Math.max(1, Math.ceil(totalItems / state.pageSize));
        if (state.page > totalPages) state.page = totalPages;
        if (state.page < 1) state.page = 1;

        const start = (state.page - 1) * state.pageSize;
        const pageItems = filtered.slice(start, start + state.pageSize);

        const tbody = document.getElementById('hydroTableBody');
        const emptyState = document.getElementById('hydroEmptyState');

        if (pageItems.length === 0) {
            tbody.innerHTML = '';
            emptyState.classList.add('hydro-is-visible');
        } else {
            emptyState.classList.remove('hydro-is-visible');
            tbody.innerHTML = pageItems
                .map((p) => {
                    const status = getStatus(p);
                    const expiryStatus = getExpiryStatus(p);
                    // O selo aparece sempre, inclusive em "Válido": sem ele,
                    // uma data sozinha obriga a conferir o calendário de cabeça.
                    const expiryCell = p.validade
                        ? `<div class="hydro-expiry-cell">
                             <span class="hydro-expiry-date">${formatDate(p.validade)}</span>
                             <span class="hydro-badge ${expiryBadgeClass(expiryStatus)}">${expiryStatus}</span>
                           </div>`
                        : `<div class="hydro-expiry-cell">
                             <span class="hydro-badge hydro-badge-neutral">Não vence</span>
                           </div>`;
                    return `
          <tr data-id="${p.id}">
            <td class="hydro-product-cell-wrap" data-label="Produto">
              <div class="hydro-product-cell">
                <div>
                  <div class="hydro-product-name">${escapeHtml(p.name)}</div>
                  <div class="hydro-product-desc">${escapeHtml(p.desc)}</div>
                </div>
              </div>
            </td>
            <td data-label="Lote">${p.lote ? escapeHtml(p.lote) : '<span class="hydro-text-muted">—</span>'}</td>
            <td data-label="Categoria">${escapeHtml(p.category)}</td>
            <td class="hydro-qty" data-label="Quantidade">${formatQuantity(p.quantity, p.unit)}</td>
            <td data-label="Estoque mínimo">${formatQuantity(p.minStock, p.unit)}</td>
            <td data-label="Validade">${expiryCell}</td>
            <td data-label="Status"><span class="hydro-badge ${statusBadgeClass(status)}">${status}</span></td>
            <td class="hydro-col-actions" data-label="Ações">
              <div class="hydro-row-actions">
                <button class="hydro-action-btn hydro-action-view" title="Ver detalhes" aria-label="Ver detalhes de ${escapeHtml(p.name)}" data-id="${p.id}"><i class="hydro-ic hydro-ic-eye"></i></button>
                ${podeGerenciarProdutos() ? `<button class="hydro-action-btn hydro-action-edit" title="Editar produto" aria-label="Editar ${escapeHtml(p.name)}" data-id="${p.id}"><i class="hydro-ic hydro-ic-pencil"></i></button>` : ''}
                <button class="hydro-action-btn hydro-action-history" title="Histórico de movimentações" aria-label="Histórico de movimentações de ${escapeHtml(p.name)}" data-id="${p.id}"><i class="hydro-ic hydro-ic-history"></i></button>
                ${podeGerenciarProdutos() ? `<button class="hydro-action-btn hydro-action-delete" title="Excluir produto" aria-label="Excluir ${escapeHtml(p.name)}" data-id="${p.id}"><i class="hydro-ic hydro-ic-trash"></i></button>` : ''}
              </div>
            </td>
          </tr>`;
                })
                .join('');
        }

        renderFooter(totalItems, start, pageItems.length, totalPages);
        bindRowActions();
    }

    function renderFooter(totalItems, start, shownCount, totalPages) {
        const footerCount = document.getElementById('hydroFooterCount');
        if (totalItems === 0) {
            footerCount.textContent = 'Mostrando 0 a 0 de 0 itens';
        } else {
            footerCount.textContent = `Mostrando ${start + 1} a ${start + shownCount} de ${totalItems} itens`;
        }

        const pagination = document.getElementById('hydroPagination');
        const pages = buildPageList(state.page, totalPages);

        let html = `<button class="hydro-page-btn" id="hydroPagePrev" ${state.page === 1 ? 'disabled' : ''} aria-label="Página anterior"><i class="hydro-ic hydro-ic-chevron-left"></i></button>`;
        pages.forEach((item) => {
            if (item === '...') {
                html += `<span class="hydro-page-ellipsis">…</span>`;
            } else {
                html += `<button class="hydro-page-btn ${item === state.page ? 'hydro-active' : ''}" data-page="${item}">${item}</button>`;
            }
        });
        html += `<button class="hydro-page-btn" id="hydroPageNext" ${state.page === totalPages ? 'disabled' : ''} aria-label="Próxima página"><i class="hydro-ic hydro-ic-chevron-right"></i></button>`;

        pagination.innerHTML = html;

        pagination.querySelectorAll('[data-page]').forEach((btn) => {
            btn.addEventListener('click', () => {
                state.page = Number(btn.dataset.page);
                renderTable();
            });
        });
        const prevBtn = document.getElementById('hydroPagePrev');
        const nextBtn = document.getElementById('hydroPageNext');
        if (prevBtn) prevBtn.addEventListener('click', () => { state.page--; renderTable(); });
        if (nextBtn) nextBtn.addEventListener('click', () => { state.page++; renderTable(); });
    }

    function buildPageList(current, total) {
        if (total <= 5) {
            return Array.from({ length: total }, (_, i) => i + 1);
        }
        const pages = [1];
        if (current > 3) pages.push('...');
        const start = Math.max(2, current - 1);
        const end = Math.min(total - 1, current + 1);
        for (let i = start; i <= end; i++) pages.push(i);
        if (current < total - 2) pages.push('...');
        pages.push(total);
        return pages;
    }

    /* ================= Row actions ================= */
    function bindRowActions() {
        document.querySelectorAll('.hydro-action-view').forEach((btn) =>
            btn.addEventListener('click', () => openViewModal(Number(btn.dataset.id)))
        );
        document.querySelectorAll('.hydro-action-edit').forEach((btn) =>
            btn.addEventListener('click', () => openEditModal(Number(btn.dataset.id)))
        );
        document.querySelectorAll('.hydro-action-history').forEach((btn) =>
            btn.addEventListener('click', () => openHistoryModal(Number(btn.dataset.id)))
        );
        document.querySelectorAll('.hydro-action-delete').forEach((btn) =>
            btn.addEventListener('click', () => openDeleteModal(Number(btn.dataset.id)))
        );
    }

    /* ================= Modal engine ================= */
    const modalOverlay = document.getElementById('hydroModalOverlay');
    const modalTitle = document.getElementById('hydroModalTitle');
    const modalBody = document.getElementById('hydroModalBody');
    const modalFooter = document.getElementById('hydroModalFooter');
    const inventoryCameraModal = document.getElementById('hydroInventoryCameraModal');
    const inventoryCameraVideo = document.getElementById('hydroInventoryCameraVideo');
    const inventoryCameraStatus = document.getElementById('hydroInventoryCameraStatus');
    let activeInventoryScanner = null;
    let inventoryCameraRequest = 0;

    function closeInventoryCamera() {
        inventoryCameraRequest++;
        if (activeInventoryScanner) activeInventoryScanner.stop();
        activeInventoryScanner = null;
        inventoryCameraModal.hidden = true;
    }

    inventoryCameraModal.addEventListener('click', (event) => {
        if (event.target.closest('[data-inventory-camera-close]')) closeInventoryCamera();
    });

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && !inventoryCameraModal.hidden) {
            closeInventoryCamera();
            // A câmera abre por cima do "Editar produto": o Esc fecha só a
            // câmera. Sem isto o mesmo Esc fechava também o formulário
            // (listener registrado logo abaixo) e as edições se perdiam.
            event.stopImmediatePropagation();
        }
    });

    function startInventoryCamera(input) {
        const request = ++inventoryCameraRequest;
        inventoryCameraModal.hidden = false;
        inventoryCameraStatus.textContent = 'Solicitando acesso à câmera…';
        window.HydraBarcodeScanner.start(
            inventoryCameraVideo,
            (value) => {
                const digits = String(value || '').trim();
                if (!/^\d{8,14}$/.test(digits)) {
                    inventoryCameraStatus.textContent = 'Código lido fora do limite de 8 a 14 dígitos. Tente novamente.';
                    return;
                }
                input.value = digits;
                input.dispatchEvent(new Event('input', { bubbles: true }));
                closeInventoryCamera();
                input.focus();
            },
            (error) => {
                inventoryCameraStatus.textContent = error.message || 'Não foi possível ler o código.';
            }
        ).then((scanner) => {
            if (request !== inventoryCameraRequest || inventoryCameraModal.hidden) {
                scanner.stop();
                return;
            }
            activeInventoryScanner = scanner;
            inventoryCameraStatus.textContent = 'Aponte a câmera para o código de barras.';
        }).catch((error) => {
            if (request === inventoryCameraRequest && !inventoryCameraModal.hidden) {
                inventoryCameraStatus.textContent = error.message || 'Não foi possível iniciar a câmera.';
            }
        });
    }

    // Chamado antes de fechar pelo Esc, por clique fora ou por "Cancelar";
    // devolvendo false o modal continua aberto (Entrada/Saída com itens).
    let modalAntesDeFechar = null;

    function openModal({ title, bodyHtml, footerHtml, onMount, largo, classe, antesDeFechar }) {
        modalTitle.textContent = title;
        modalBody.innerHTML = bodyHtml;
        modalFooter.innerHTML = footerHtml;
        const modalEl = modalOverlay.querySelector('.hydro-modal');
        // "largo": formulário com campos lado a lado (Editar produto).
        modalEl.classList.toggle('hydro-modal--largo', Boolean(largo));
        // "classe": modal com layout próprio (Entrada/Saída de estoque).
        modalEl.classList.remove('hydro-modal--mov', 'hydro-modal--detalhes');
        if (classe) modalEl.classList.add(classe);
        modalAntesDeFechar = antesDeFechar || null;
        modalOverlay.classList.add('hydro-show');
        if (onMount) onMount();
    }

    function closeModal() {
        if (!modalOverlay.classList.contains('hydro-show')) return;
        if (modalAntesDeFechar && !modalAntesDeFechar()) return;
        modalAntesDeFechar = null;
        closeInventoryCamera();
        modalOverlay.classList.remove('hydro-show');
    }

    // O "x" do cabeçalho foi removido: cada modal fecha pelo botão
    // "Fechar"/"Cancelar" do rodapé, pelo Esc ou clicando fora.
    modalOverlay.addEventListener('click', (e) => {
        if (e.target === modalOverlay) closeModal();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeModal();
    });

    /* ---- View modal ---- */
    function openViewModal(id) {
        const p = products.find((x) => x.id === id);
        if (!p) return;
        const status = getStatus(p);
        const expiryStatus = getExpiryStatus(p);
        const validadeValue = p.validade
            ? `${formatDate(p.validade)}${expiryStatus !== 'Válido' ? ` <span class="hydro-badge ${expiryBadgeClass(expiryStatus)}">${expiryStatus}</span>` : ''}`
            : 'Não aplicável';
        openModal({
            title: p.name,
            bodyHtml: `
        <div class="hydro-detail-row"><span>Próximo lote a sair</span><span>${p.lote ? escapeHtml(p.lote) : '—'}</span></div>
        <div class="hydro-detail-row"><span>Categoria</span><span>${escapeHtml(p.category)}</span></div>
        <div class="hydro-detail-row"><span>Quantidade</span><span>${formatQuantity(p.quantity, p.unit)}</span></div>
        <div class="hydro-detail-row"><span>Estoque mínimo</span><span>${formatQuantity(p.minStock, p.unit)}</span></div>
        <div class="hydro-detail-row"><span>Validade</span><span>${validadeValue}</span></div>
        <div class="hydro-detail-row"><span>Preço unitário</span><span>${p.price === null ? 'Defina o preço deste item' : formatCurrency(p.price)}</span></div>
        <div class="hydro-detail-row"><span>Status</span><span><span class="hydro-badge ${statusBadgeClass(status)}">${status}</span></span></div>
        <section class="hydro-lotes" aria-labelledby="hydroLotesTitulo">
          <h3 id="hydroLotesTitulo">Lotes em estoque</h3>
          <div id="hydroLotesConteudo"><p class="hydro-lotes-info">Carregando os lotes…</p></div>
        </section>
      `,
            footerHtml: `<button class="hydro-btn hydro-btn-outline hydro-btn-sm" id="hydroModalOkBtn">Fechar</button>`,
            classe: 'hydro-modal--detalhes',
        });
        document.getElementById('hydroModalOkBtn').addEventListener('click', closeModal);
        carregarLotes(p);
    }

    /* Lotes do produto na janela "Ver detalhes": cada remessa com saldo,
       validade e (para quem gerencia produtos) o custo de compra. A ordem
       é FEFO — o primeiro da lista é o que sai primeiro na venda. */
    async function carregarLotes(p) {
        const alvo = () => document.getElementById('hydroLotesConteudo');
        let lotes;
        if (usingRealApi) {
            try {
                ({ lotes } = await window.hydraApi(`/estoque/lotes?id_produto=${encodeURIComponent(p.id)}`));
            } catch (err) {
                if (alvo()) alvo().innerHTML = `<p class="hydro-lotes-info">${escapeHtml(err.message || 'Não foi possível carregar os lotes.')}</p>`;
                return;
            }
        } else {
            // Demonstração: o produto do catálogo local tem um lote só.
            lotes = p.quantity > 0 ? [{ codigo: p.lote || 'SEM-LOTE', validade: p.validade, quantidade: p.quantity, custo_unitario: p.costPrice || null, recebido_em: null }] : [];
        }
        const el = alvo();
        if (!el) return; // janela fechada enquanto carregava

        const comSaldo = lotes.filter((l) => Number(l.quantidade) > 0.0005);
        if (comSaldo.length === 0) {
            el.innerHTML = '<p class="hydro-lotes-info">Nenhum lote com saldo. Lance uma <strong>Entrada de Estoque</strong> para criar um.</p>';
            return;
        }
        const mostrarCusto = comSaldo.some((l) => l.custo_unitario !== null && l.custo_unitario !== undefined);
        const linhas = comSaldo.map((l, i) => {
            const situacao = getExpiryStatus({ validade: l.validade });
            const badge = situacao && situacao !== 'Válido'
                ? ` <span class="hydro-badge ${expiryBadgeClass(situacao)}">${situacao}</span>` : '';
            return `<tr>
              <td><strong>${escapeHtml(l.codigo)}</strong>${i === 0 && comSaldo.length > 1 ? ' <span class="hydro-badge hydro-badge-neutral">sai primeiro</span>' : ''}</td>
              <td>${l.validade ? formatDate(l.validade) + badge : '<span class="hydro-lotes-muted">Sem validade</span>'}</td>
              <td class="hydro-lotes-num">${formatQuantity(l.quantidade, p.unit)}</td>
              ${mostrarCusto ? `<td class="hydro-lotes-num">${l.custo_unitario !== null && l.custo_unitario !== undefined ? formatCurrency(Number(l.custo_unitario)) : '—'}</td>` : ''}
              <td>${l.recebido_em ? formatDate(String(l.recebido_em).slice(0, 10)) : '—'}</td>
            </tr>`;
        }).join('');
        el.innerHTML = `
          <div class="hydro-lotes-scroll">
            <table class="hydro-lotes-tabela">
              <thead><tr>
                <th>Lote</th><th>Validade</th><th class="hydro-lotes-num">Saldo</th>
                ${mostrarCusto ? '<th class="hydro-lotes-num">Custo un.</th>' : ''}<th>Recebido em</th>
              </tr></thead>
              <tbody>${linhas}</tbody>
            </table>
          </div>
          <p class="hydro-lotes-info">${comSaldo.length} ${comSaldo.length === 1 ? 'lote' : 'lotes'} · total ${formatQuantity(p.quantity, p.unit)}. Na venda e na saída, sai primeiro o lote que vence antes.</p>`;
    }

    /* ---- Edit modal ---- */
    function openEditModal(id) {
        const p = products.find((x) => x.id === id);
        if (!p) return;
        const categories = Array.from(new Set(products.map((x) => x.category))).sort();

        // RN04 — só o Administrador pode alterar preços de produtos; para os
        // demais perfis (Estoquista), os campos de preço nem aparecem no
        // formulário de edição.
        // RN04 - quem edita preco e quem tem "produtos.editar_preco", a
        // mesma permissao que o back-end exige; antes a tela olhava o
        // perfil legado e escondia o campo de um cargo que tinha a
        // permissao, ou mostrava para um que nao tinha.
        const podeEditarPreco = usuarioPermissoes.includes('produtos.editar_preco');
        const priceFieldsHtml = podeEditarPreco
            ? `
        <fieldset class="hydro-edit-secao">
          <legend>Preços</legend>
          <div class="hydro-edit-linha">
            <div class="hydro-form-group">
              <label for="hydroEditCostPrice">Preço de custo <span class="hydro-edit-opcional">(opcional)</span></label>
              <div class="hydro-edit-prefixo"><span>R$</span>
                <input type="number" id="hydroEditCostPrice" min="0" step="0.01" placeholder="0,00" value="${p.costPrice || ''}">
              </div>
            </div>
            <div class="hydro-form-group">
              <label for="hydroEditSalePrice">Preço de venda</label>
              <div class="hydro-edit-prefixo"><span>R$</span>
                <input type="number" id="hydroEditSalePrice" min="0" step="0.01" placeholder="0,00" value="${p.price === null ? '' : p.price}">
              </div>
            </div>
          </div>
        </fieldset>`
            : '';

        /* A quantidade e a descrição saíram deste formulário para evitar
           erros. A quantidade só muda por "Entrada de Estoque" e "Saída de
           Estoque", que registram o motivo de cada movimentação; aqui ela
           aparece só para consulta. A descrição continua gravada no produto
           e é reenviada sem mudança ao salvar (o back-end trata campo
           ausente como vazio e a apagaria). */
        openModal({
            title: 'Editar produto',
            largo: true,
            bodyHtml: `
        <fieldset class="hydro-edit-secao">
          <legend>Produto</legend>
          <div class="hydro-form-group">
            <label for="hydroEditName">Nome do produto</label>
            <input type="text" id="hydroEditName" value="${escapeHtml(p.name)}">
          </div>
          <div class="hydro-form-group">
            <label for="hydroEditCategory">Categoria</label>
            <input type="text" id="hydroEditCategory" list="hydroEditCategoryList" maxlength="60"
                   autocomplete="off" value="${escapeHtml(p.category)}">
            <datalist id="hydroEditCategoryList">
              ${categories.map((c) => `<option value="${escapeHtml(c)}"></option>`).join('')}
            </datalist>
          </div>
          <div class="hydro-form-group">
            <label for="hydroEditBarcode">Código de barras <span class="hydro-edit-opcional">(opcional)</span></label>
            <div class="hydro-barcode-input-row">
              <input type="text" id="hydroEditBarcode" inputmode="numeric" minlength="8" maxlength="14"
                     pattern="[0-9]{8,14}" autocomplete="off" placeholder="8 a 14 dígitos"
                     value="${escapeHtml(p.barcode || '')}" aria-describedby="hydroEditBarcodeAjuda">
              <button type="button" class="hydro-btn hydro-btn-outline hydro-btn-sm" id="hydroEditBarcodeCamera">
                <i class="hydro-ic hydro-ic-camera" aria-hidden="true"></i> Ler com câmera
              </button>
            </div>
            <span class="hydro-edit-ajuda" id="hydroEditBarcodeAjuda">Pode ficar vazio. Se informado, use de 8 a 14 números.</span>
          </div>
        </fieldset>${priceFieldsHtml}
        <fieldset class="hydro-edit-secao">
          <legend>Estoque</legend>
          <p class="hydro-edit-estoque-atual">
            <span>Estoque atual</span>
            <strong>${escapeHtml(formatQuantity(p.quantity, p.unit))}</strong>
          </p>
          <p class="hydro-edit-ajuda">Para mudar a quantidade, use <strong>Entrada de Estoque</strong> ou <strong>Saída de Estoque</strong>: assim fica registrado o motivo.</p>
          <div class="hydro-edit-linha">
            <div class="hydro-form-group">
              <label for="hydroEditMin">Estoque mínimo</label>
              <input type="number" id="hydroEditMin" min="0" value="${p.minStock}" aria-describedby="hydroEditMinAjuda">
              <span class="hydro-edit-ajuda" id="hydroEditMinAjuda">Use 0 para não receber alerta.</span>
            </div>
            <div class="hydro-form-group">
              <label for="hydroEditValidade">Data de validade <span class="hydro-edit-opcional">(opcional)</span></label>
              <input type="date" id="hydroEditValidade" value="${p.validade || ''}"
                     min="${p.validade && p.validade < todayIso() ? p.validade : todayIso()}">
            </div>
          </div>
        </fieldset>
      `,
            footerHtml: `
        <button class="hydro-btn hydro-btn-outline hydro-btn-sm" id="hydroModalCancelBtn">Cancelar</button>
        <button class="hydro-btn hydro-btn-primary hydro-btn-sm" id="hydroModalSaveBtn">Salvar alterações</button>
      `,
        });

        document.getElementById('hydroModalCancelBtn').addEventListener('click', closeModal);
        const editBarcodeInput = document.getElementById('hydroEditBarcode');
        editBarcodeInput.addEventListener('input', () => {
            editBarcodeInput.value = editBarcodeInput.value.replace(/\D/g, '').slice(0, 14);
        });
        document.getElementById('hydroEditBarcodeCamera').addEventListener('click', () => {
            startInventoryCamera(editBarcodeInput);
        });
        document.getElementById('hydroModalSaveBtn').addEventListener('click', async () => {
            const name = document.getElementById('hydroEditName').value.trim();
            const category = normalizeCategory(document.getElementById('hydroEditCategory').value, categories);
            const minStockRaw = document.getElementById('hydroEditMin').value.trim();
            const minStock = Math.max(0, Number(minStockRaw) || 0);
            const validade = document.getElementById('hydroEditValidade').value || null;
            const barcode = editBarcodeInput.value.trim();
            // Só existem no formulário para quem tem produtos.editar_preco (RN04).
            const costPriceInput = document.getElementById('hydroEditCostPrice');
            const salePriceInput = document.getElementById('hydroEditSalePrice');
            const costPrice = costPriceInput ? Number(costPriceInput.value) || 0 : p.costPrice || 0;
            const salePrice = salePriceInput
                ? (salePriceInput.value.trim() === '' ? null : Number(salePriceInput.value))
                : p.price;

            if (!name) {
                showToast('Informe o nome do produto');
                return;
            }
            // A categoria virou campo livre (antes era um <select>, que nunca
            // podia ficar vazio) — sem esta guarda o usuário só veria a
            // mensagem genérica do back-end.
            if (!category) {
                showToast('Informe a categoria do produto');
                return;
            }
            if (barcode !== '' && !/^\d{8,14}$/.test(barcode)) {
                showToast('Código de barras: informe de 8 a 14 dígitos numéricos ou deixe vazio');
                editBarcodeInput.focus();
                return;
            }
            // RN02: apagar o campo não pode virar 0 em silêncio.
            if (minStockRaw === '' || Number(minStockRaw) < 0) {
                limparErrosDeCampo();
                marcarErroDeCampo('estoque_minimo', 'Informe o estoque mínimo (use 0 se não precisar de alerta)');
                return;
            }
            if (salePriceInput && salePrice !== null && (!Number.isFinite(salePrice) || salePrice <= 0)) {
                showToast('Informe um preço de venda válido');
                return;
            }
            if (salePriceInput && salePrice === null && p.price !== null) {
                showToast('Informe um preço de venda válido');
                return;
            }
            // Mesma regra do cadastro, mas só quando a data muda: um produto
            // que venceu na prateleira continua editável (RF19).
            if (validade && validade !== p.validade && validade < todayIso()) {
                showToast('A data de validade informada já passou');
                return;
            }

            if (usingRealApi) {
                const saveBtn = document.getElementById('hydroModalSaveBtn');
                saveBtn.disabled = true;
                try {
                    /* Sem "quantidade" no corpo: a edição não mexe no saldo
                       (ele só muda por Entrada/Saída de Estoque). A descrição
                       vai com o valor atual, para o back-end não apagá-la. */
                    const body = {
                        nome: name,
                        descricao: p.desc,
                        categoria: category,
                        codigo_barras: barcode || null,
                        preco_custo: costPrice || null,
                        preco_venda: salePrice,
                        estoque_minimo: minStock,
                        unidade: p.unit,
                        // O modal de edicao ainda nao expoe o lote; reenviar o
                        // valor atual evita que o PUT o apague (o backend trata
                        // campo ausente como vazio).
                        lote: p.lote,
                        validade,
                        status: p.status || 'ativo',
                    };
                    limparErrosDeCampo();
                    const { produto } = await window.hydraApi(`/produtos/${p.id}`, {
                        method: 'PUT',
                        body,
                    });
                    Object.assign(p, mapApiProduct(produto));
                    closeModal();
                    refreshAll();
                    showToast('Produto atualizado com sucesso');
                } catch (err) {
                    marcarErroDeCampo(err.data && err.data.campo, err.message);
                    showToast(err.message);
                    saveBtn.disabled = false;
                }
                return;
            }

            p.name = name;
            p.category = category;
            p.barcode = barcode;
            p.minStock = minStock;
            p.validade = validade;
            if (salePriceInput) {
                p.costPrice = costPrice;
                p.price = salePrice;
            }

            closeModal();
            refreshAll();
            showToast('Produto atualizado com sucesso');
        });
    }

    /* ---- Histórico de movimentações (RF10) ---- */
    async function openHistoryModal(id) {
        const p = products.find((x) => x.id === id);
        if (!p) return;

        openModal({
            title: `Movimentações — ${p.name}`,
            bodyHtml: '<p class="hydro-detail-row"><span>Carregando…</span></p>',
            footerHtml: `<button class="hydro-btn hydro-btn-outline hydro-btn-sm" id="hydroModalOkBtn">Fechar</button>`,
        });
        document.getElementById('hydroModalOkBtn').addEventListener('click', closeModal);

        if (!usingRealApi) {
            modalBody.innerHTML = '<p class="hydro-detail-row"><span>Histórico de movimentações disponível após login (demonstração não guarda esse histórico).</span></p>';
            return;
        }

        try {
            const { movimentacoes } = await window.hydraApi(`/produtos/${p.id}/movimentacoes`);
            if (!movimentacoes.length) {
                modalBody.innerHTML = '<p class="hydro-detail-row"><span>Nenhuma movimentação registrada para este produto.</span></p>';
                return;
            }
            const ORIGEM_LABELS = { cadastro: 'Cadastro', ajuste_manual: 'Ajuste manual', venda: 'Venda', cancelamento_venda: 'Venda cancelada' };
            modalBody.innerHTML = movimentacoes
                .map((m) => {
                    const tipoLabel = m.tipo === 'entrada' ? 'Entrada' : 'Saída';
                    const origemLabel = ORIGEM_LABELS[m.origem] || m.origem;
                    // id_usuario é anulável (ON DELETE SET NULL no schema), então o
                    // nome pode vir vazio em movimentações de usuários já removidos.
                    const usuarioLabel = m.nome_usuario || 'Usuário removido';
                    return `
          <div class="hydro-detail-row hydro-mov-row">
            <span class="hydro-mov-info">
              <strong class="hydro-mov-when">${formatDateTime(m.data_movimentacao)}</strong>
              <span class="hydro-mov-meta">${escapeHtml(origemLabel)} · ${escapeHtml(usuarioLabel)}</span>
            </span>
            <span class="hydro-badge ${m.tipo === 'entrada' ? 'hydro-badge-ok' : 'hydro-badge-critical'}">${tipoLabel} · ${formatQuantity(m.quantidade, p.unit)}</span>
          </div>`;
                })
                .join('');
        } catch (err) {
            modalBody.innerHTML = `<p class="hydro-detail-row"><span>${escapeHtml(err.message)}</span></p>`;
        }
    }

    /* ---- Excluir produto (RF02, RN03, RN20) ---- */
    function openDeleteModal(id) {
        const p = products.find((x) => x.id === id);
        if (!p) return;

        openModal({
            title: 'Confirmar exclusão',
            bodyHtml: `<p>Tem certeza de que deseja excluir o produto <strong>${escapeHtml(p.name)}</strong>? Se ele já tiver vendas registradas, será apenas inativado, preservando o histórico (RN03).</p>`,
            footerHtml: `
        <button class="hydro-btn hydro-btn-outline hydro-btn-sm" id="hydroModalCancelBtn">Cancelar</button>
        <button class="hydro-btn hydro-btn-danger hydro-btn-sm" id="hydroModalConfirmBtn">Excluir</button>
      `,
        });

        document.getElementById('hydroModalCancelBtn').addEventListener('click', closeModal);
        document.getElementById('hydroModalConfirmBtn').addEventListener('click', async () => {
            const confirmBtn = document.getElementById('hydroModalConfirmBtn');
            confirmBtn.disabled = true;

            if (usingRealApi) {
                try {
                    const { inativado } = await window.hydraApi(`/produtos/${p.id}`, { method: 'DELETE' });
                    // Inativado continua na lista, com a etiqueta "Inativo",
                    // igual ao que a tela mostra depois de recarregar.
                    if (inativado) p.status = 'inativo';
                    else products = products.filter((x) => x.id !== p.id);
                    closeModal();
                    refreshAll();
                    showToast(inativado ? `"${p.name}" já tinha vendas registradas e foi inativado` : `"${p.name}" removido`);
                } catch (err) {
                    showToast(err.message);
                    confirmBtn.disabled = false;
                }
                return;
            }

            products = products.filter((x) => x.id !== p.id);
            closeModal();
            refreshAll();
            showToast(`"${p.name}" removido`);
        });
    }

    /* ---- Entrada / Saída de estoque (documento com vários itens) ----
       Abre por cima da tela de Estoque. O usuário busca o produto, ele
       entra numa lista, pode ser removido, e "Finalizar" grava tudo de uma
       vez em POST /api/estoque/documentos (DocumentoEstoqueController):
       ou o documento inteiro entra, ou nada muda. Na saída o back-end
       escolhe os lotes por FEFO (vence primeiro, sai primeiro). */
    const MOTIVOS_ENTRADA = {
        reposicao_programada: 'Reposição programada',
        compra_emergencial: 'Compra emergencial',
        devolucao_cliente: 'Devolução de cliente',
        transferencia_filial: 'Transferência entre filiais',
        correcao_inventario: 'Ajuste de contagem do estoque',
    };
    const MOTIVOS_SAIDA = {
        vencimento: 'Vencimento',
        perda: 'Perda ou avaria',
        consumo_interno: 'Consumo interno',
        transferencia: 'Transferência entre filiais',
        devolucao_fornecedor: 'Devolução ao fornecedor',
    };
    // Mesma regra do back-end para a justificativa da saída.
    const MIN_JUSTIFICATIVA = 10;

    function opcoesHtml(mapa, selecionado) {
        return Object.entries(mapa)
            .map(([valor, rotulo]) => `<option value="${valor}"${valor === selecionado ? ' selected' : ''}>${escapeHtml(rotulo)}</option>`)
            .join('');
    }

    function numeroDoCampo(valor) {
        const texto = String(valor ?? '').trim().replace(',', '.');
        if (texto === '') return null;
        const n = Number(texto);
        return Number.isFinite(n) ? n : NaN;
    }

    function openMovementModal(type) {
        const isEntrada = type === 'entrada';
        const rotuloAcao = isEntrada ? 'entrada' : 'saída';
        // Itens da lista: { id, name, unit, saldo, category, quantidade, custo, lote, validade }
        const itens = [];
        // Prévia do número desta entrada: é o lote dos itens com o campo em branco.
        let loteAutomatico = '';

        // Entrada: só o motivo (sem tipo, fornecedor, nota nem descrição). O
        // back-end grava como "entrada_manual", que não exige esses campos.
        const cabecalhoHtml = isEntrada
            ? `
        <div class="hydro-form-group">
          <label for="hydroMovMotivo">Motivo *</label>
          <select id="hydroMovMotivo">${opcoesHtml(MOTIVOS_ENTRADA, 'reposicao_programada')}</select>
        </div>`
            : `
        <div class="hydro-form-group">
          <label for="hydroMovSubtipo">Motivo da saída *</label>
          <select id="hydroMovSubtipo">${opcoesHtml(MOTIVOS_SAIDA, 'vencimento')}</select>
        </div>
        <div class="hydro-form-group">
          <label for="hydroMovJustificativa">Justificativa * <span class="hydro-edit-opcional">(mínimo 10 caracteres)</span></label>
          <textarea id="hydroMovJustificativa" rows="2" maxlength="500" placeholder="Ex.: Produtos vencidos retirados da gôndola na conferência da manhã."></textarea>
        </div>
        <p class="hydro-edit-ajuda"><strong>Venda não entra aqui.</strong> A baixa de venda é feita pelo Caixa; esta tela registra só as saídas manuais.</p>`;

        openModal({
            title: isEntrada ? 'Nova entrada de estoque' : 'Nova saída de estoque',
            classe: 'hydro-modal--mov',
            bodyHtml: `
        <fieldset class="hydro-edit-secao">
          <legend>Documento</legend>
          ${cabecalhoHtml}
        </fieldset>
        <fieldset class="hydro-edit-secao">
          <legend>Itens da ${rotuloAcao}</legend>
          <div class="hydro-mov-filtros">
            <div class="hydro-form-group hydro-mov-filtro-busca">
              <label for="hydroMovBusca">Buscar produto</label>
              <div class="hydro-search hydro-mov-busca">
                <i class="hydro-ic hydro-ic-search"></i>
                <input type="text" id="hydroMovBusca" autocomplete="off" placeholder="Nome do produto ou código de barras">
              </div>
            </div>
            <div class="hydro-form-group">
              <label for="hydroMovFiltroCategoria">Categoria</label>
              <select id="hydroMovFiltroCategoria">
                <option value="">Todas</option>
                ${Array.from(new Set(products.filter((p) => p.status !== 'inativo').map((p) => p.category).filter(Boolean)))
                    .sort((a, b) => a.localeCompare(b, 'pt-BR'))
                    .map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('')}
              </select>
            </div>
            <div class="hydro-form-group">
              <label for="hydroMovFiltroStatus">Situação do estoque</label>
              <select id="hydroMovFiltroStatus">
                <option value="">Todas</option>
                <option value="abaixo">Abaixo do mínimo</option>
                <option value="Esgotado">Esgotado</option>
                <option value="Atenção">Atenção (perto do mínimo)</option>
                <option value="Em estoque">Em estoque</option>
              </select>
            </div>
            <div class="hydro-form-group">
              <label for="hydroMovFiltroValidade">Validade</label>
              <select id="hydroMovFiltroValidade">
                <option value="">Todas</option>
                <option value="Vencido">Vencido</option>
                <option value="Vence em breve">Vence em até ${EXPIRY_WARNING_DAYS} dias</option>
                <option value="Válido">Válido</option>
                <option value="Não vence">Sem validade</option>
              </select>
            </div>
          </div>
          <div class="hydro-mov-resultados" id="hydroMovResultados" hidden></div>
          <div class="hydro-mov-lista" id="hydroMovLista"></div>
        </fieldset>
        <p class="hydro-mov-erro" id="hydroMovErro" role="alert" hidden></p>
      `,
            footerHtml: `
        <div class="hydro-mov-resumo" id="hydroMovResumo"></div>
        <button class="hydro-btn hydro-btn-outline hydro-btn-sm" id="hydroModalCancelBtn">Cancelar</button>
        <button class="hydro-btn ${isEntrada ? 'hydro-btn-primary' : 'hydro-btn-danger'} hydro-btn-sm" id="hydroModalConfirmBtn">Finalizar ${rotuloAcao}</button>
      `,
            // Clicar fora ou apertar Esc com itens na lista pede confirmação:
            // um clique errado não pode jogar fora uma nota inteira digitada.
            antesDeFechar: () => itens.length === 0 || window.confirm(`Descartar a ${rotuloAcao} com ${itens.length} ${itens.length === 1 ? 'item' : 'itens'}?`),
        });

        const listaEl = document.getElementById('hydroMovLista');
        const resumoEl = document.getElementById('hydroMovResumo');
        const erroEl = document.getElementById('hydroMovErro');
        const buscaEl = document.getElementById('hydroMovBusca');
        const confirmBtn = document.getElementById('hydroModalConfirmBtn');
        const subtipoEl = document.getElementById('hydroMovSubtipo');
        const justificativaEl = document.getElementById('hydroMovJustificativa');

        function mostrarErro(mensagem) {
            erroEl.textContent = mensagem || '';
            erroEl.hidden = !mensagem;
            if (mensagem) erroEl.scrollIntoView({ block: 'nearest' });
        }

        function renderResumo() {
            const unidades = itens.reduce((soma, item) => soma + (Number(numeroDoCampo(item.quantidade)) || 0), 0);
            let texto = `<span><strong>${itens.length}</strong> ${itens.length === 1 ? 'item' : 'itens'}</span>`
                + `<span><strong>${unidades.toLocaleString('pt-BR', { maximumFractionDigits: 3 })}</strong> unidades</span>`;
            if (isEntrada) {
                const total = itens.reduce((soma, item) => {
                    const q = Number(numeroDoCampo(item.quantidade)) || 0;
                    const c = Number(numeroDoCampo(item.custo)) || 0;
                    return soma + q * c;
                }, 0);
                texto += `<span>Custo total <strong>${formatCurrency(total)}</strong></span>`;
            }
            resumoEl.innerHTML = texto;
            confirmBtn.disabled = itens.length === 0;
        }

        function renderLista() {
            if (itens.length === 0) {
                listaEl.innerHTML = `
          <div class="hydro-mov-vazio">
            <i class="hydro-ic hydro-ic-box"></i>
            <p>Nenhum produto na lista</p>
            <span>Busque acima e escolha o produto para adicioná-lo.</span>
          </div>`;
                renderResumo();
                return;
            }

            const colunasEntrada = isEntrada
                ? '<th>Custo un. (R$)</th><th>Lote</th><th>Validade</th>'
                : '';
            listaEl.innerHTML = `
        <div class="hydro-mov-tabela-scroll">
          <table class="hydro-mov-tabela">
            <thead>
              <tr>
                <th>Produto</th>
                <th>Quantidade</th>
                ${colunasEntrada}
                <th class="hydro-col-actions" aria-label="Remover"></th>
              </tr>
            </thead>
            <tbody>
              ${itens.map((item, i) => {
                const passo = item.unit === 'un' ? '1' : '0.001';
                const excede = !isEntrada && Number(numeroDoCampo(item.quantidade)) > item.saldo;
                const camposEntrada = isEntrada ? `
                <td><input type="text" inputmode="decimal" class="hydro-mov-input" data-i="${i}" data-campo="custo" value="${escapeHtml(item.custo)}" placeholder="0,00" aria-label="Custo unitário de ${escapeHtml(item.name)}"></td>
                <td><input type="text" class="hydro-mov-input" data-i="${i}" data-campo="lote" maxlength="50" value="${escapeHtml(item.lote)}" placeholder="${escapeHtml(loteAutomatico || 'Automático')}" title="Em branco, o lote recebe o número desta entrada${loteAutomatico ? ` (${escapeHtml(loteAutomatico)})` : ''}" aria-label="Lote de ${escapeHtml(item.name)}"></td>
                <td><input type="date" class="hydro-mov-input" data-i="${i}" data-campo="validade" value="${escapeHtml(item.validade)}" min="${todayIso()}" aria-label="Validade de ${escapeHtml(item.name)}"></td>` : '';
                const sugerido = isEntrada && item.sugestao
                    && item.lote === item.sugestao.lote && item.validade === item.sugestao.validade;
                return `
              <tr class="${excede ? 'hydro-mov-linha-erro' : ''}">
                <td>
                  <div class="hydro-mov-produto">
                    <strong>${escapeHtml(item.name)}</strong>
                    <span>${escapeHtml(item.category || '')}${item.category ? ' · ' : ''}saldo ${formatQuantity(item.saldo, item.unit)}</span>
                    ${sugerido ? `<span class="hydro-mov-sugestao">Lote e validade sugeridos (${item.sugestao.dias} dias) — confira</span>` : ''}
                    ${excede ? `<span class="hydro-mov-aviso">Maior que o saldo (${formatQuantity(item.saldo, item.unit)})</span>` : ''}
                  </div>
                </td>
                <td>
                  <div class="hydro-mov-qtd">
                    <input type="number" class="hydro-mov-input" data-i="${i}" data-campo="quantidade" min="${passo}" step="${passo}" value="${escapeHtml(item.quantidade)}" aria-label="Quantidade de ${escapeHtml(item.name)}">
                    <span>${escapeHtml(item.unit)}</span>
                  </div>
                </td>
                ${camposEntrada}
                <td class="hydro-col-actions">
                  <button type="button" class="hydro-icon-btn hydro-mov-remover" data-i="${i}" aria-label="Remover ${escapeHtml(item.name)}" title="Remover da lista">
                    <i class="hydro-ic hydro-ic-trash"></i>
                  </button>
                </td>
              </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
        ${isEntrada ? `<p class="hydro-mov-nota-lote" id="hydroMovNotaLote">${textoNotaLote()}</p>` : ''}`;
            renderResumo();
        }

        /* Lote em branco recebe o número desta entrada (ENT-AAAA-NNNNN). O
           número vem de uma prévia do servidor (não reserva): se outra
           entrada for gravada antes, esta fica com o seguinte — o servidor
           é quem decide na hora de gravar. */
        function textoNotaLote() {
            return loteAutomatico
                ? `Lote em branco recebe o número desta entrada: <strong>${escapeHtml(loteAutomatico)}</strong>. Para produto com lote na embalagem, digite o do fabricante.`
                : 'Lote em branco recebe o número desta entrada, gerado ao finalizar. Para produto com lote na embalagem, digite o do fabricante.';
        }

        function aplicarLoteAutomatico(numero) {
            loteAutomatico = numero || '';
            listaEl.querySelectorAll('input[data-campo="lote"]').forEach((campo) => {
                campo.placeholder = loteAutomatico || 'Automático';
                campo.title = `Em branco, o lote recebe o número desta entrada${loteAutomatico ? ` (${loteAutomatico})` : ''}`;
            });
            const nota = document.getElementById('hydroMovNotaLote');
            if (nota) nota.innerHTML = textoNotaLote();
        }

        function adicionarProduto(produto, opcoes = {}) {
            if (!opcoes.silencioso) mostrarErro('');
            const existente = itens.findIndex((item) => item.id === produto.id);
            if (existente >= 0) {
                // O mesmo produto duas vezes vira um item só (o back-end recusa repetido).
                const atual = Number(numeroDoCampo(itens[existente].quantidade)) || 0;
                if (opcoes.silencioso) return false; // "Adicionar todos" não soma em quem já está
                itens[existente].quantidade = String(atual + 1);
                renderLista();
                showToast(`"${produto.name}" já estava na lista — quantidade +1`);
                return true;
            }
            if (!isEntrada && produto.quantity <= 0) {
                if (!opcoes.silencioso) mostrarErro(`"${produto.name}" está sem saldo e não pode sair.`);
                return false;
            }
            const sugestao = isEntrada ? sugestaoDeLote(produto) : null;
            itens.push({
                id: produto.id,
                name: produto.name,
                unit: produto.unit || 'un',
                category: produto.category,
                saldo: produto.quantity,
                quantidade: '1',
                custo: isEntrada && produto.costPrice ? String(produto.costPrice.toFixed(2)).replace('.', ',') : '',
                lote: sugestao ? sugestao.lote : '',
                validade: sugestao ? sugestao.validade : '',
                // Lote/validade ainda iguais à sugestão: a linha mostra o aviso "confira".
                sugestao,
            });
            if (opcoes.silencioso) return true;
            renderLista();
            renderResultados();
            // Já deixa a quantidade do novo item pronta para digitar.
            const campo = listaEl.querySelector(`input[data-i="${itens.length - 1}"][data-campo="quantidade"]`);
            if (campo) { campo.focus(); campo.select(); }
            return true;
        }

        // Edição dos campos da lista sem redesenhar (não perde o foco).
        listaEl.addEventListener('input', (e) => {
            const campo = e.target.closest('.hydro-mov-input');
            if (!campo) return;
            const item = itens[Number(campo.dataset.i)];
            item[campo.dataset.campo] = campo.value;
            renderResumo();
            // Mexeu no lote ou na validade sugeridos: o aviso "confira" sai da linha.
            if (item.sugestao && (campo.dataset.campo === 'lote' || campo.dataset.campo === 'validade')) {
                const aviso = campo.closest('tr').querySelector('.hydro-mov-sugestao');
                if (aviso) aviso.remove();
                item.sugestao = null;
            }
        });
        // Na saída, o aviso de "maior que o saldo" aparece ao sair do campo.
        listaEl.addEventListener('change', (e) => {
            if (!isEntrada && e.target.closest('[data-campo="quantidade"]')) renderLista();
        });
        listaEl.addEventListener('click', (e) => {
            const btn = e.target.closest('.hydro-mov-remover');
            if (!btn) return;
            itens.splice(Number(btn.dataset.i), 1);
            mostrarErro('');
            renderLista();
            renderResultados();
            buscaEl.focus();
        });

        /* ---- Filtros além do nome: categoria, situação do estoque e
           validade (mesmas regras da tabela do Estoque). Valem para as
           sugestões da busca e, quando algum está escolhido, mostram logo
           abaixo os produtos que combinam, com "Adicionar" e "Adicionar
           todos" (ex.: dar saída em todos os vencidos de uma vez). */
        const filtroCategoriaEl = document.getElementById('hydroMovFiltroCategoria');
        const filtroStatusEl = document.getElementById('hydroMovFiltroStatus');
        const filtroValidadeEl = document.getElementById('hydroMovFiltroValidade');
        const resultadosEl = document.getElementById('hydroMovResultados');
        const MAX_RESULTADOS = 50;

        function passaNosFiltros(p) {
            if (filtroCategoriaEl.value && p.category !== filtroCategoriaEl.value) return false;
            const status = getStatus(p);
            const filtroStatus = filtroStatusEl.value;
            if (filtroStatus === 'abaixo') {
                if (!['Esgotado', 'Crítico', 'Baixo'].includes(status)) return false;
            } else if (filtroStatus && status !== filtroStatus) {
                return false;
            }
            if (filtroValidadeEl.value && (getExpiryStatus(p) || 'Não vence') !== filtroValidadeEl.value) return false;
            return true;
        }

        const filtroAtivo = () => Boolean(filtroCategoriaEl.value || filtroStatusEl.value || filtroValidadeEl.value);
        const disponiveis = () => products.filter((p) => p.status !== 'inativo' && passaNosFiltros(p));
        const podeAdicionar = (p) => isEntrada || p.quantity > 0;

        function renderResultados() {
            if (!filtroAtivo()) {
                resultadosEl.hidden = true;
                resultadosEl.innerHTML = '';
                return;
            }
            const encontrados = disponiveis().sort((a, b) =>
                (URGENCIA[getStatus(a)] ?? 9) - (URGENCIA[getStatus(b)] ?? 9) || a.name.localeCompare(b.name, 'pt-BR'));
            const faltam = encontrados.filter((p) => podeAdicionar(p) && !itens.some((item) => item.id === p.id));
            resultadosEl.hidden = false;
            if (encontrados.length === 0) {
                resultadosEl.innerHTML = '<p class="hydro-mov-resultados-vazio">Nenhum produto ativo com esses filtros.</p>';
                return;
            }
            const mostrados = encontrados.slice(0, MAX_RESULTADOS);
            resultadosEl.innerHTML = `
          <div class="hydro-mov-resultados-topo">
            <span><strong>${encontrados.length}</strong> ${encontrados.length === 1 ? 'produto encontrado' : 'produtos encontrados'}${encontrados.length > MAX_RESULTADOS ? ` · mostrando ${MAX_RESULTADOS}` : ''}</span>
            <div class="hydro-mov-resultados-acoes">
              <button type="button" class="hydro-btn hydro-btn-outline hydro-btn-sm" data-mov-limpar>Limpar filtros</button>
              <button type="button" class="hydro-btn hydro-btn-primary hydro-btn-sm" data-mov-todos ${faltam.length ? '' : 'disabled'}>Adicionar todos${faltam.length ? ` (${faltam.length})` : ''}</button>
            </div>
          </div>
          <ul class="hydro-mov-resultados-lista">
            ${mostrados.map((p) => {
                const naLista = itens.some((item) => item.id === p.id);
                const status = getStatus(p);
                const validade = getExpiryStatus(p);
                return `
            <li>
              <div class="hydro-mov-produto">
                <strong>${escapeHtml(p.name)}</strong>
                <span>${escapeHtml(p.category || '')}${p.category ? ' · ' : ''}saldo ${formatQuantity(p.quantity, p.unit)} · mínimo ${formatQuantity(p.minStock, p.unit)}${p.validade ? ` · vence ${formatDate(p.validade)}` : ''}</span>
              </div>
              <span class="hydro-badge ${statusBadgeClass(status)}">${escapeHtml(status)}</span>
              ${validade && validade !== 'Válido' ? `<span class="hydro-badge ${expiryBadgeClass(validade)}">${escapeHtml(validade)}</span>` : ''}
              <button type="button" class="hydro-btn hydro-btn-outline hydro-btn-sm" data-mov-add="${p.id}" ${naLista || !podeAdicionar(p) ? 'disabled' : ''}>
                ${naLista ? 'Na lista' : (podeAdicionar(p) ? '+ Adicionar' : 'Sem saldo')}
              </button>
            </li>`;
            }).join('')}
          </ul>`;
        }

        [filtroCategoriaEl, filtroStatusEl, filtroValidadeEl].forEach((el) => el.addEventListener('change', () => {
            renderResultados();
            if (buscaEl.value.trim() && buscaEl.hydraSugestoes) buscaEl.hydraSugestoes.atualizar();
        }));

        resultadosEl.addEventListener('click', (e) => {
            if (e.target.closest('[data-mov-limpar]')) {
                filtroCategoriaEl.value = '';
                filtroStatusEl.value = '';
                filtroValidadeEl.value = '';
                renderResultados();
                buscaEl.focus();
                return;
            }
            if (e.target.closest('[data-mov-todos]')) {
                const novos = disponiveis().filter((p) => adicionarProduto(p, { silencioso: true })).length;
                mostrarErro('');
                renderLista();
                renderResultados();
                showToast(`${novos} ${novos === 1 ? 'produto adicionado' : 'produtos adicionados'} à lista`);
                return;
            }
            const btn = e.target.closest('[data-mov-add]');
            if (!btn) return;
            const produto = products.find((p) => p.id === Number(btn.dataset.movAdd));
            if (produto) adicionarProduto(produto);
        });

        if (window.hydraSugestoesBusca) {
            window.hydraSugestoesBusca(buscaEl, {
                rotulo: 'Produtos para adicionar',
                buscar: (termo) => window.hydraSugestoesBusca
                    .filtrar(disponiveis(), termo, { nome: (p) => p.name, codigos: (p) => [p.barcode] })
                    .map((p) => ({
                        titulo: p.name,
                        detalhe: `${p.category ? `${p.category} · ` : ''}saldo ${formatQuantity(p.quantity, p.unit)}`,
                        selo: itens.some((item) => item.id === p.id) ? 'na lista' : '',
                        desabilitado: !isEntrada && p.quantity <= 0,
                        dado: p,
                    })),
                aoEscolher(item) {
                    adicionarProduto(item.dado);
                    buscaEl.value = '';
                },
            });
        }
        // Enter sem sugestão marcada: código de barras exato (leitor USB).
        buscaEl.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            const termo = buscaEl.value.trim();
            if (!termo) return;
            const porCodigo = disponiveis().find((p) => p.barcode && p.barcode === termo);
            if (porCodigo) {
                adicionarProduto(porCodigo);
                buscaEl.value = '';
            } else if (/^\d{8,14}$/.test(termo)) {
                mostrarErro(filtroAtivo()
                    ? `Nenhum produto com o código ${termo} dentro dos filtros escolhidos.`
                    : `Nenhum produto ativo com o código ${termo}.`);
            }
        });

        renderLista();
        buscaEl.focus();

        if (isEntrada) {
            if (usingRealApi) {
                window.hydraApi('/estoque/documentos/proximo-numero?tipo=entrada')
                    .then(({ numero }) => aplicarLoteAutomatico(numero))
                    .catch(() => { /* sem prévia: fica "Automático" e o servidor numera ao gravar */ });
            } else {
                aplicarLoteAutomatico(`ENT-${new Date().getFullYear()}-00001`); // demonstração
            }
        }

        function validar() {
            if (itens.length === 0) return 'Adicione pelo menos um produto.';
            if (!isEntrada && justificativaEl.value.trim().length < MIN_JUSTIFICATIVA) {
                return 'Descreva a saída em pelo menos 10 caracteres.';
            }
            for (const item of itens) {
                const q = numeroDoCampo(item.quantidade);
                if (q === null || !(q > 0)) return `"${item.name}": informe uma quantidade maior que zero.`;
                if (item.unit === 'un' && !Number.isInteger(q)) return `"${item.name}": a quantidade em unidades deve ser um número inteiro.`;
                if (!isEntrada && q > item.saldo) return `"${item.name}": quantidade maior que o saldo (${formatQuantity(item.saldo, item.unit)}).`;
                if (isEntrada) {
                    const c = numeroDoCampo(item.custo);
                    if (Number.isNaN(c) || (c !== null && c < 0)) return `"${item.name}": custo unitário inválido.`;
                    if (item.validade && item.validade < todayIso()) return `"${item.name}": a validade informada já passou.`;
                }
            }
            return null;
        }

        document.getElementById('hydroModalCancelBtn').addEventListener('click', () => closeModal());
        confirmBtn.addEventListener('click', async () => {
            const erro = validar();
            if (erro) {
                mostrarErro(erro);
                return;
            }
            mostrarErro('');

            if (usingRealApi) {
                const corpo = {
                    tipo: isEntrada ? 'entrada' : 'saida',
                    subtipo: isEntrada ? 'entrada_manual' : subtipoEl.value,
                    justificativa: isEntrada ? '' : justificativaEl.value.trim(),
                    itens: itens.map((item) => {
                        const linha = { id_produto: item.id, quantidade: numeroDoCampo(item.quantidade) };
                        if (isEntrada) {
                            linha.custo_unitario = numeroDoCampo(item.custo);
                            linha.lote = item.lote.trim();
                            linha.validade = item.validade;
                        }
                        return linha;
                    }),
                };
                if (isEntrada) {
                    corpo.motivo = document.getElementById('hydroMovMotivo').value;
                    corpo.data_documento = todayIso();
                }

                confirmBtn.disabled = true;
                confirmBtn.textContent = 'Gravando…';
                try {
                    await window.hydraApi('/estoque/documentos', { method: 'POST', body: corpo });
                } catch (err) {
                    mostrarErro(err.message || `Não foi possível gravar a ${rotuloAcao}.`);
                    confirmBtn.disabled = false;
                    confirmBtn.textContent = `Finalizar ${rotuloAcao}`;
                    return;
                }
                // Saldo, lote e validade mudam no servidor: recarrega a lista.
                try {
                    const { produtos } = await window.hydraApi('/produtos');
                    products = produtos.map(mapApiProduct);
                } catch (err) {
                    showToast('Movimentação gravada. Recarregue a página para ver os saldos novos.');
                }
            } else {
                // Demonstração pública: só altera a lista local.
                itens.forEach((item) => {
                    const p = products.find((x) => x.id === item.id);
                    if (!p) return;
                    const q = numeroDoCampo(item.quantidade);
                    p.quantity += isEntrada ? q : -q;
                });
            }

            const qtdItens = itens.length;
            itens.length = 0; // lista gravada: fechar não pede mais confirmação
            closeModal();
            refreshAll();
            showToast(`${isEntrada ? 'Entrada' : 'Saída'} finalizada: ${qtdItens} ${qtdItens === 1 ? 'item' : 'itens'}`);
            // Uma saída pode criar um alerta (esgotado, abaixo do mínimo):
            // confere já, para o pop-up de alerta (notificacoes.js) avisar.
            if (usingRealApi && window.hydraVerificarAlertas) window.hydraVerificarAlertas();
        });
    }

    /* ================= Toast ================= */
    let toastTimer = null;
    function showToast(message) {
        const toast = document.getElementById('hydroToast');
        toast.textContent = message;
        toast.classList.add('hydro-show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toast.classList.remove('hydro-show'), 2600);
    }

    /* ================= Refresh orchestration ================= */
    function refreshAll() {
        renderCategoryOptions();
        renderTable();
    }

    /* ================= Wiring: filters, search, buttons ================= */
    const searchInputEl = document.getElementById('hydroSearchInput');

    searchInputEl.addEventListener('input', (e) => {
        state.search = e.target.value.trim().toLowerCase();
        state.page = 1;
        renderTable();
    });

    /* Sugestões de produto enquanto digita (js/sugestoes-busca.js). A
       tabela já filtra a cada tecla; a lista mostra os produtos que
       combinam, com categoria e saldo, e escolher um deixa a tabela só
       com ele. Também acha pelo código de barras. */
    if (window.hydraSugestoesBusca) {
        window.hydraSugestoesBusca(searchInputEl, {
            buscar: (termo) => window.hydraSugestoesBusca
                .filtrar(products, termo, { nome: (p) => p.name, codigos: (p) => [p.barcode] })
                .map((p) => ({
                    titulo: p.name,
                    detalhe: `${p.category ? `${p.category} · ` : ''}${formatQuantity(p.quantity, p.unit)} em estoque`,
                    selo: p.status === 'inativo' ? 'inativo' : '',
                })),
            aoEscolher(item) {
                searchInputEl.value = item.titulo;
                searchInputEl.dispatchEvent(new Event('input', { bubbles: true }));
            },
        });
    }

    /* O Relatório manda o termo pela URL (?busca=) ao clicar em "Ver produto"
       nos alertas de estoque e validade — aqui a tela já abre filtrada. */
    const buscaDaUrl = new URLSearchParams(window.location.search).get('busca');
    if (buscaDaUrl) {
        searchInputEl.value = buscaDaUrl;
        state.search = buscaDaUrl.trim().toLowerCase();
    }

    document.getElementById('hydroFilterCategoria').addEventListener('change', (e) => {
        state.category = e.target.value;
        state.page = 1;
        renderTable();
    });

    document.getElementById('hydroFilterStatus').addEventListener('change', (e) => {
        state.status = e.target.value;
        state.page = 1;
        renderTable();
    });

    document.getElementById('hydroFilterValidade').addEventListener('change', (e) => {
        state.validade = e.target.value;
        state.page = 1;
        renderTable();
    });

    document.getElementById('hydroBtnNovoProduto').addEventListener('click', () => { window.location.href = 'produtos.html'; });
    document.getElementById('hydroBtnEntrada').addEventListener('click', () => openMovementModal('entrada'));
    document.getElementById('hydroBtnSaida').addEventListener('click', () => openMovementModal('saida'));

    /* ================= Sidebar nav (cosmético, demo de página única) ================= */
    document.querySelectorAll('.hydro-menu a[data-view]').forEach((link) => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            if (link.dataset.view === 'sair') {
                window.hydraApi('/auth/logout', { method: 'POST' }).finally(() => {
                    window.location.href = 'login.html';
                });
                return;
            }
            document.querySelectorAll('.hydro-menu a').forEach((a) => a.classList.remove('hydro-active'));
            link.classList.add('hydro-active');
            closeSidebar();
            if (link.dataset.view !== 'estoque') {
                showToast('Esta é uma demonstração — apenas as telas de Estoque, Equipe e Configurações estão implementadas');
            }
        });
    });

    /* ================= Erro no campo do formulário de edição =================
       O back-end devolve "campo" junto do erro de validação; aqui o input
       correspondente ganha destaque e a mensagem aparece logo abaixo dele,
       em vez de só um toast genérico sem dizer onde está o problema (QA 008). */
    const CAMPO_PARA_INPUT = {
        nome: 'hydroEditName',
        categoria: 'hydroEditCategory',
        preco_venda: 'hydroEditSalePrice',
        codigo_barras: 'hydroEditBarcode',
        estoque_minimo: 'hydroEditMin',
        validade: 'hydroEditValidade',
    };

    function limparErrosDeCampo() {
        document.querySelectorAll('.hydro-field-error').forEach((el) => el.remove());
        document.querySelectorAll('[aria-invalid="true"]').forEach((el) => {
            el.removeAttribute('aria-invalid');
            el.style.borderColor = '';
        });
    }

    function marcarErroDeCampo(campo, mensagem) {
        const input = campo && document.getElementById(CAMPO_PARA_INPUT[campo]);
        if (!input) return;
        input.setAttribute('aria-invalid', 'true');
        input.style.borderColor = '#d93636';
        const msg = document.createElement('small');
        msg.className = 'hydro-field-error';
        msg.id = input.id + 'Erro';
        msg.style.cssText = 'display:block;color:#d93636;margin-top:4px;font-size:12px;';
        msg.textContent = mensagem;
        input.setAttribute('aria-describedby', msg.id);
        // Campo com "R$" ou com o botão da câmera ao lado: a mensagem vai
        // abaixo da linha inteira, não espremida ao lado do campo.
        const linha = input.closest('.hydro-edit-prefixo, .hydro-barcode-input-row') || input;
        linha.insertAdjacentElement('afterend', msg);
        input.focus();
    }

    /* ================= Guarda de sessão + carga de produtos =================
       Visitantes não autenticados (demo pública) continuam vendo a tela com o
       catálogo de demonstração local (RF02: produtos reais exigem login). */
    (async function initAuthAndProducts() {
        if (!window.hydraApi) {
            products = seedProducts();
            refreshAll();
            return;
        }

        /* Produtos saem junto com a sessão, e não depois dela: as duas
           chamadas rodam em paralelo. O catch vazio só evita o aviso de
           Promise rejeitada sem tratamento quando o visitante não chega a
           esperá-la; o erro real é tratado no await mais abaixo. */
        const produtosPromise = window.hydraApi('/produtos');
        produtosPromise.catch(() => {});

        let usuario;
        try {
            ({ usuario } = await window.hydraSessao());
        } catch (err) {
            // Só quem não está logado (401) vê o catálogo de demonstração.
            // Outra falha (rede, servidor) mostrava esses produtos inventados
            // a um usuário logado, como se fossem os da loja.
            if (!window.hydraEhVisitante(err)) {
                window.hydraAvisoFalhaSessao(err);
                aplicarBotoesPorPermissao(); // sem permissões carregadas: esconde Novo produto/Entrada/Saída
                products = [];
                refreshAll();
                return;
            }
            products = seedProducts();
            refreshAll();
            return;
        }

        usuarioPermissoes = usuario.permissoes || [];
        const nameEl = document.getElementById('hydroUserName');
        if (nameEl) nameEl.textContent = (usuario.nome || '').split(' ')[0];
        window.hydraAplicarMenuPorPermissao(usuario);
        // Quem não pode nem consultar o estoque não tem o que ver aqui.
        if (!window.hydraGuardaDeTela(usuario, ['estoque.consultar'])) return;
        aplicarBotoesPorPermissao();

        try {
            const { produtos } = await produtosPromise;
            products = produtos.map(mapApiProduct);
            usingRealApi = true;
        } catch (err) {
            /* O usuário está autenticado e passou pela guarda, então um erro
               aqui é falha de rede ou do servidor — NÃO é falta de permissão.
               Cair no catálogo de demonstração mostraria produtos inventados
               como se fossem os da loja, e o estoquista tomaria decisão de
               compra em cima deles. Melhor a tela vazia com o aviso. */
            products = [];
            showToast('Não foi possível carregar os produtos. Recarregue a página.');
        }
        refreshAll();
    })();

    /* Ver detalhes e histórico são leitura e ficam para todo mundo que
       chegou até aqui; editar e excluir exigem "produtos.gerenciar". O
       visitante da demo pública (sem permissão nenhuma carregada) continua
       com os botões, porque ali nada chega ao banco. */
    function podeGerenciarProdutos() {
        return !usingRealApi || usuarioPermissoes.includes('produtos.gerenciar');
    }

    /* Botões de ação conforme o cargo: "Consultar Estoque" sozinho dá uma
       tela de leitura, sem cadastrar produto nem lançar movimentação. */
    function aplicarBotoesPorPermissao() {
        const podeCadastrar = usuarioPermissoes.includes('produtos.gerenciar');
        const podeLancar = usuarioPermissoes.includes('estoque.lancar');
        document.getElementById('hydroBtnNovoProduto').hidden = !podeCadastrar;
        document.getElementById('hydroBtnEntrada').hidden = !podeLancar;
        document.getElementById('hydroBtnSaida').hidden = !podeLancar;
    }

    /* ================= Mobile sidebar ================= */
    // Abrir/fechar, fundo escuro, Esc e aria-expanded ficam em
    // window.hydraMenuLateral (api.js), igual em todas as telas.
    function closeSidebar() {
        if (window.hydraMenuLateral) window.hydraMenuLateral().fechar();
    }
})();