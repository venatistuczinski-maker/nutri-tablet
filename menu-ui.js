import {faoDensityUrl, ibgeMeasuresUrl, isMass, measureDefault, measureKey, measureOptions} from './household-measures.js';
import {days, meals, validDate} from './domain.js';
import {foods, tacoUrl} from './foods.js';
import {searchCatalog} from './food-search.js';
import {canLinkDinner, dinnerIndex, dinnerIsLinked, grams, itemFood, localDate, lunchIndex, nutrients, shoppingList, storedMealItems, totals, validateCustomFood, validateItems, validateRecipe, weekDates, withLinkedDinner} from './nutrition.js';

const number = new Intl.NumberFormat('pt-BR', {maximumFractionDigits: 2});
const format = value => number.format(value);
const dateLabel = date => date.split('-').reverse().join('/');
const fruitSaladId = '10000000-0000-4000-8000-000000000003';
const fruitSalad = {
  name: 'Salada de frutas',
  instructions: 'Misture banana-prata, maçã Fuji e mamão Formosa em partes iguais de peso comestível.',
  yieldGrams: 300,
  portions: 3,
  items: [182, 222, 225].map(food => ({food, quantity: 100, unit: 'g'})),
};
const houseToast = {
  name: 'Torrada de presunto e queijo',
  detail: 'Por unidade · pão francês 50 g, presunto 15 g e muçarela 20 g',
  keywords: 'torrada torradas sanduiche misto quente lanche lanches',
  item: {
    recipeId: '10000000-0000-4000-8000-000000000005',
    recipe: {
      name: 'Torrada de presunto e queijo',
      instructions: 'Monte com pão francês, presunto e muçarela e aqueça.',
      yieldGrams: 85,
      portions: 1,
      items: [[53, 50], [439, 15], [463, 20]].map(([food, quantity]) => ({food, quantity, unit: 'g'})),
    },
  },
};
const extraFoods = [
  {id: '10000000-0000-4000-8000-000000000001', name: 'Cacau em pó sem açúcar',
    source: 'USDA SR28 · alimento 19165', kcal: 228, protein: 19.60, carbs: 57.90, fat: 13.70},
  {id: '10000000-0000-4000-8000-000000000002', name: 'Leite de vaca integral (3,25% de gordura)',
    source: 'USDA SR28 · alimento 01077', kcal: 61, protein: 3.15, carbs: 4.80, fat: 3.25},
  {id: '10000000-0000-4000-8000-000000000004', name: 'Ovos mexidos',
    source: 'USDA SR28 · alimento 01132', kcal: 149, protein: 9.99, carbs: 1.61, fat: 10.98},
];
const extraSources = ' · <a href="https://www.ars.usda.gov/ARSUserFiles/80400535/Data/SR/SR28/reports/sr28fg19.pdf#page=324" target="_blank" rel="noopener noreferrer">USDA · cacau em pó</a> · <a href="https://www.ars.usda.gov/ARSUserFiles/80400525/Data/SR/SR28/reports/sr28fg01.pdf#page=632" target="_blank" rel="noopener noreferrer">USDA · leite integral</a> · <a href="https://www.ars.usda.gov/ARSUserFiles/80400525/Data/SR/SR28/reports/sr28fg01.pdf#page=393" target="_blank" rel="noopener noreferrer">USDA · ovos mexidos</a>';
const foodChoices = customFoods => [
  ...[...customFoods, ...extraFoods].map(food => ({name: food.name, detail: food.source, food, item: {customFood: food}})),
  ...foods.map(food => ({name: food.name, detail: `TACO nº ${food.id}${food.id === 455 ? ' · bebida genérica pronta' : food.id === 491 ? ' · pó genérico' : ''}`, food, item: {food: food.id}})),
];
const nutrientNames = {kcal: 'Energia (kcal)', protein: 'Proteínas (g)', carbs: 'Carboidratos (g)', fat: 'Lipídios (g)'};
const nutrientLabel = values => `VET ${format(values.kcal)} kcal · Proteínas ${format(values.protein)} g · Carboidratos ${format(values.carbs)} g · Lipídios ${format(values.fat)} g`;
const source = `<p class="muted">Valores por peso comestível. Traços são tratados como zero. <a href="${tacoUrl}" target="_blank" rel="noopener noreferrer">TACO, NEPA/UNICAMP, 4ª edição, 2011</a> · <a href="https://www.tbca.net.br/" target="_blank" rel="noopener noreferrer">Consultar TBCA online</a>${extraSources}</p>`;

const measureHelp = `<p>As medidas com peso aparecem primeiro. Confirme as estimativas sugeridas ou informe a pesagem. Para guardar um peso da Casa, toque em “Guardar padrão” ou use “Aprovar e guardar medidas deste formulário”. Salve para gravar os padrões no cofre. Fontes de referência: <a href="${ibgeMeasuresUrl}" target="_blank" rel="noopener noreferrer">IBGE · POF</a> e <a href="${faoDensityUrl}" target="_blank" rel="noopener noreferrer">FAO/INFOODS · densidades</a>.</p>`;

function measureDraft(state) {
  const values = structuredClone(state.measurePreferences ?? {});
  let changed = false;
  return {values, set(key, unit, weight) {
    values[key] ??= {};
    values[key][unit] = weight;
    changed = true;
  }, commit(next) {
    if (changed) next.measurePreferences = values;
  }, saved() {changed = false;}};
}

function bindBatchMeasures(form, notify) {
  const button = form.querySelector('[data-batch-measures]');
  if (!button) return;
  button.onclick = () => {
    const rows = [...form.querySelectorAll('[data-batch-ready]')];
    const weights = new Map();
    for (const row of rows) {
      const key = row.dataset.batchReady;
      const weight = row.querySelector('[data-weight]').valueAsNumber;
      if (weights.has(key) && weights.get(key) !== weight) {
        return notify('Há pesos diferentes para a mesma medida do mesmo alimento. Guarde individualmente o peso escolhido.');
      }
      weights.set(key, weight);
    }
    for (const row of rows) {
      const approval = row.querySelector('[data-approve]');
      if (!approval.hidden) approval.click();
      row.querySelector('[data-save-measure]').click();
    }
    notify(rows.length
      ? `${rows.length} medidas preparadas. Salve o formulário para guardar no cofre.`
      : 'Escolha uma medida sugerida ou ajuste um peso para guardar em lote.');
  };
}

function customFoodFields() {
  return `<label>Nome<input name="name" required maxlength="100"></label>
    <label>Fonte dos valores<input name="source" required maxlength="200" placeholder="Ex.: rótulo do produto"></label>
    <label>Referência de medidas<select name="measureReference"><option value="">Pesagem própria</option><option value="geleia">Geleia de frutas · IBGE</option></select></label>
    <div class="nutrition-controls">${nutrients.map(key => `<label>${nutrientNames[key]}<input name="${key}" type="number" min="0" max="${key === 'kcal' ? 1000 : 100}" step="any" required inputmode="decimal"></label>`).join('')}</div>`;
}

function readCustomFood(form) {
  const food = {id: crypto.randomUUID(), name: form.elements.name.value.trim(), source: form.elements.source.value.trim()};
  if (form.elements.measureReference.value) food.measureReference = form.elements.measureReference.value;
  for (const key of nutrients) food[key] = form.elements[key].valueAsNumber;
  validateCustomFood(food);
  return food;
}

export function createNutritionUI({main, esc, notify, discard, markDirty, persist, openWeekReport}) {
  let date, phase, people, recipeId, flushMenu;
  const reset = () => { date = localDate(); phase = 'planned'; people = 30; recipeId = ''; flushMenu = undefined; };
  reset();

  function itemEditor(items, customFoods, recipes, weights, changed, update, readonly, registerFood, snackPicker = false) {
    const root = document.createElement('div');
    const preparations = Object.entries(recipes).map(([recipeId, recipe]) => ({name: recipe.name, detail: 'Ficha técnica', item: {recipe, recipeId}}));
    if (registerFood) preparations.push(houseToast, {
      name: fruitSalad.name, detail: 'Receita padrão · banana, maçã e mamão em partes iguais · 100 g por porção',
      keywords: 'lanches lanche sem acucar adicionado',
      item: {recipe: fruitSalad, recipeId: fruitSaladId},
    });
    root.innerHTML = `<div class="food-rows"></div><div class="picker" ${readonly ? 'hidden' : ''}>${snackPicker ? `<div class="weekly-actions" aria-label="Atalhos de lanche">
      <button type="button" class="secondary" data-add-toast>Adicionar torrada</button>
      ${['Leite com Nescau', 'Cacau em pó', 'Leite integral', 'Salada de frutas', 'Ovos mexidos', 'Lanches'].map(term => `<button type="button" class="secondary" data-snack-search="${term}">${term}</button>`).join('')}
      </div>` : ''}<label>Buscar alimento${preparations.length ? ' ou preparação' : ''}<input type="search" autocomplete="off"></label><p class="search-status" role="status"></p><div class="search-results"></div><button type="button" class="secondary" data-more-food hidden>Mostrar mais resultados</button>${registerFood ? '<button type="button" class="secondary" data-register-food>Cadastrar alimento</button>' : ''}</div>`;
    const rows = root.querySelector('.food-rows');
    const search = root.querySelector('input[type=search]');
    const results = root.querySelector('.search-results');
    const pendingEstimates = new WeakMap();
    const changedMeasures = new WeakSet();
    function setConversion(item, [gramsPerUnit, source, kind]) {
      item.gramsPerUnit = gramsPerUnit;
      item.conversion = {source, kind};
    }
    function suggestWeight(item) {
      if (readonly || isMass(item.unit) || item.gramsPerUnit != null || pendingEstimates.has(item)) return;
      const suggestion = measureDefault(item, item.unit, weights.values);
      if (!suggestion) return;
      if (suggestion[2] === 'estimate') pendingEstimates.set(item, suggestion);
      else setConversion(item, suggestion);
    }
    function renderRows(focusIndex) {
      rows.innerHTML = '';
      items.forEach((item, index) => {
        suggestWeight(item);
        const row = document.createElement('fieldset');
        row.className = 'food-row';
        row.disabled = readonly;
        const options = measureOptions(item, weights.values);
        const option = (unit, label = unit) => `<option value="${unit}" ${unit === item.unit ? 'selected' : ''}>${label}</option>`;
        const group = (label, units, showWeight = false) => units.length
          ? `<optgroup label="${label}">${units.map(unit => option(unit, showWeight ? `${unit} · ${format(measureDefault(item, unit, weights.values)[0])} g` : unit)).join('')}</optgroup>` : '';
        row.innerHTML = `<legend>${esc(itemFood(item)?.name ?? item.recipe.name)}</legend>
          ${item.recipeId === houseToast.item.recipeId ? `<small>${houseToast.detail}</small>` : ''}
          <label>Quantidade<input data-quantity type="number" min="0.000001" max="100000" step="any" inputmode="decimal" required value="${item.quantity}"></label>
          <label>Medida<select>${group('Com conversão disponível', options.reference, true)}
            ${group('Estimativas para aprovação', options.estimate, true)}
            ${option('g', 'g · gramas')}${option('kg', 'kg · quilogramas')}${group('Requer pesagem ou densidade', options.manual)}</select></label>
          <label data-weight-label><span>Gramas por medida</span><input data-weight type="number" min="0.000001" max="100000" step="any" inputmode="decimal" value="${pendingEstimates.get(item)?.[0] ?? item.gramsPerUnit ?? ''}"></label>
          <output></output><small data-measure-source></small><button type="button" class="secondary" data-approve hidden>Aprovar estimativa</button><button type="button" class="secondary" data-save-measure>Guardar padrão</button><button type="button" class="secondary" data-remove>Excluir item</button>`;
        const quantity = row.querySelector('[data-quantity]');
        const select = row.querySelector('select');
        const weightLabel = row.querySelector('[data-weight-label]');
        const weight = row.querySelector('[data-weight]');
        const display = row.querySelector('output');
        const measureSource = row.querySelector('[data-measure-source]');
        const saveMeasure = row.querySelector('[data-save-measure]');
        const approve = row.querySelector('[data-approve]');
        const key = measureKey(item);
        let pending = pendingEstimates.get(item);
        function sync() {
          weight.disabled = isMass(item.unit);
          weight.required = !weight.disabled;
          weightLabel.hidden = weight.disabled;
          weightLabel.querySelector('span').textContent = item.unit === 'mL'
            ? 'Densidade (g/mL)' : item.unit === 'L' ? 'Gramas por litro' : 'Gramas por medida';
          approve.hidden = !pending;
          saveMeasure.hidden = weight.disabled || !key || readonly || Boolean(pending);
          measureSource.hidden = weight.disabled;
          const conversion = pending ? {kind: 'estimate', source: pending[1]} : item.conversion;
          const label = {reference: 'Referência', estimate: pending ? 'Estimativa · aguarda aprovação' : 'Estimativa aprovada', personal: 'Peso personalizado'};
          measureSource.textContent = conversion ? `${label[conversion.kind]} · ${conversion.source}`
            : Number.isFinite(item.gramsPerUnit) ? 'Peso registrado no item' : 'Informe o peso em gramas desta medida.';
          weight.setCustomValidity(pending ? 'Aprove a estimativa ou informe o peso medido.' : '');
          if (!readonly && key && !weight.disabled && (pending || (changedMeasures.has(item) && weight.validity.valid))) {
            row.dataset.batchReady = `${key}:${item.unit}`;
          } else delete row.dataset.batchReady;
          quantity.setCustomValidity(grams(item) > 100000 ? 'Limite de 100.000 g por item.' : '');
          display.textContent = pending ? 'Estimativa ainda fora do total' :
            Number.isFinite(grams(item)) && grams(item) > 0 ? `${format(grams(item))} g` : 'Informe o peso';
        }
        function edit() { sync(); changed(); update(); }
        quantity.oninput = () => { item.quantity = quantity.valueAsNumber; edit(); };
        weight.oninput = () => {
          pending = undefined;
          pendingEstimates.delete(item);
          changedMeasures.add(item);
          setConversion(item, [weight.valueAsNumber, 'Peso informado para este item', 'personal']);
          edit();
        };
        select.onchange = () => {
          const fromGrams = item.unit === 'g';
          item.unit = select.value;
          delete item.gramsPerUnit;
          delete item.conversion;
          pending = undefined;
          pendingEstimates.delete(item);
          changedMeasures.add(item);
          suggestWeight(item);
          pending = pendingEstimates.get(item);
          if (fromGrams && item.quantity === 100 && item.unit !== 'g') {
            item.quantity = item.unit === 'kg' ? 0.1 : 1;
            quantity.value = item.quantity;
          }
          weight.value = pending?.[0] ?? item.gramsPerUnit ?? '';
          edit();
          if (!weight.disabled && !weight.value) weight.focus();
        };
        approve.onclick = () => {
          if (!pending) return;
          setConversion(item, pending);
          pending = undefined;
          pendingEstimates.delete(item);
          edit();
        };
        saveMeasure.onclick = () => {
          if (!key || weight.disabled || !weight.reportValidity()) return;
          weights.set(key, item.unit, weight.valueAsNumber);
          changedMeasures.delete(item);
          if (item.conversion?.kind !== 'estimate') item.conversion = {kind: 'personal', source: 'Padrão da Casa'};
          edit();
          notify('Padrão preparado. Salve o cardápio ou a ficha para guardar no cofre.');
        };
        row.querySelector('[data-remove]').onclick = () => {
          items.splice(index, 1); changed(); renderRows(); update(); search.focus();
        };
        sync();
        rows.append(row);
        if (focusIndex === index) quantity.focus();
      });
    }
    const status = root.querySelector('.search-status');
    const more = root.querySelector('[data-more-food]');
    let limit = 12;
    function addItem(choice) {
      if (items.length >= 100) return notify('Limite de 100 itens.');
      const item = {...choice.item, unit: 'g', quantity: 100};
      if (item.recipe) {
        const [gramsPerUnit, source, kind] = measureDefault(item, 'porção média', weights.values);
        Object.assign(item, {unit: 'porção média', quantity: 1, gramsPerUnit, conversion: {source, kind}});
      }
      items.push(item);
      search.value = '';
      renderResults();
      changed(); renderRows(items.length - 1); update();
    }
    function renderResults() {
      results.replaceChildren();
      const query = search.value.trim();
      const matches = query ? searchCatalog([...preparations, ...foodChoices(customFoods)], query) : [];
      more.hidden = matches.length <= limit;
      status.textContent = !query ? '' : matches.length
        ? `Exibindo ${Math.min(limit, matches.length)} de ${matches.length} resultados.`
        : 'Nenhum resultado. Confira o nome ou cadastre o alimento com os dados do rótulo ou de fonte validada.';
      for (const choice of matches.slice(0, limit)) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'secondary';
        button.textContent = `${choice.name} · ${choice.detail}`;
        button.onclick = () => addItem(choice);
        results.append(button);
      }
    }
    search.oninput = () => {limit = 12; renderResults();};
    more.onclick = () => {limit += 12; renderResults();};
    const toastButton = root.querySelector('[data-add-toast]');
    if (toastButton) toastButton.onclick = () => addItem(houseToast);
    for (const button of root.querySelectorAll('[data-snack-search]')) button.onclick = () => {
      search.value = button.dataset.snackSearch;
      search.oninput();
    };
    const register = root.querySelector('[data-register-food]');
    if (register) register.onclick = () => {
      if (items.length >= 100) return notify('Limite de 100 itens.');
      registerFood(search.value.trim(), food => addItem({item: {customFood: food}}));
    };
    search.onkeydown = event => { if (event.key === 'Enter') event.preventDefault(); };
    renderRows();
    return root;
  }

  const completeItems = items => items.filter(item => Number.isFinite(grams(item)) && grams(item) > 0);
  function renderMenus(state, readonly, work) {
    const dates = weekDates(date);
    work ??= {state, drafts: new Map(), dinnerLinks: new Map(), touched: new Set(), customFoods: [...(state.customFoods ?? [])],
      newFoods: [], weights: measureDraft(state), timer: null, saving: false};
    const {drafts, dinnerLinks, touched, customFoods, newFoods, weights} = work;
    const day = date;
    const edition = phase;
    const key = day + '/' + edition;
    if (!drafts.has(key)) drafts.set(key, structuredClone(storedMealItems(work.state, day, edition)));
    const linkAvailable = canLinkDinner(day, edition);
    if (linkAvailable && !dinnerLinks.has(key)) dinnerLinks.set(key, dinnerIsLinked(work.state, day, edition));
    const dinnerLinked = dinnerLinks.get(key);
    const entries = drafts.get(key);
    const weekLabel = monday => `${dateLabel(monday)} a ${dateLabel(weekDates(monday).at(-1))}`;
    main.innerHTML = `<h1>Cardápio semanal</h1>
      <section><div class="nutrition-controls"><label>Data do cardápio<input id="menu-date" type="date" value="${date}"></label>
      <label>Registro<select id="menu-phase"><option value="planned">Planejado</option><option value="served">Realizado</option></select></label></div>
      <div class="week-days" aria-label="Dias da semana">${dates.map((day, index) => `<button type="button" class="secondary" data-date="${day}" aria-pressed="${day === date}">${days[index]} ${dateLabel(day).slice(0, 5)}${Object.keys(state.datedMenus?.[day] ?? {}).length ? ' •' : ''}</button>`).join('')}</div>
      <p>Semana de ${weekLabel(dates[0])}</p>
      <label>Histórico por semana<select id="menu-history"><option value="">Selecionar semana</option></select></label>
      <div class="weekly-actions"><button type="button" class="secondary" id="kitchen-week">Imprimir para a cozinha</button>
      <button type="button" class="secondary" id="pdf-week">Exportar PDF nutricional</button></div>
      <p id="weekly-save-status" role="status"></p>
      <p id="daily-vet" class="nutrition-total" aria-live="polite"></p>
      <p>Quantidades por pessoa. Use frações decimais, como 0,5 fatia ou 2 colheres.</p>${measureHelp}
      <form id="dated-menu-form">${meals.map((name, index) => `<fieldset class="nutrition-meal"><legend>${name}</legend>
        ${index === dinnerIndex && linkAvailable ? `<label class="remember-login"><input type="checkbox" id="link-dinner" ${dinnerLinked ? 'checked' : ''} ${readonly ? 'disabled' : ''}> Repetir almoço no jantar</label>` : ''}
        <div data-meal="${index}"></div><p data-vet="${index}" class="nutrition-total"></p></fieldset>`).join('')}
      ${readonly ? '' : '<button type="button" class="secondary" data-batch-measures>Aprovar e guardar medidas deste formulário</button>'}
      <button ${readonly ? 'hidden' : ''}>Salvar cardápio da semana</button></form>${source}</section>
      ${readonly ? '' : `<dialog id="menu-food-dialog" aria-labelledby="menu-food-title">
        <h2 id="menu-food-title">Cadastrar alimento</h2>
        <p>Use valores por 100 g de parte comestível, obtidos do rótulo ou de fonte nutricional validada. Salve o cardápio para gravar o alimento no cofre.</p>
        <form>${customFoodFields()}<p class="menu-food-error" role="status"></p>
          <button type="submit">Adicionar à refeição</button><button type="button" data-cancel-food class="secondary">Cancelar</button>
        </form></dialog>`}
      <section><h2>Lista de compras da semana</h2><label>Pessoas<input id="shopping-people" type="number" min="1" max="10000" value="${people}" inputmode="numeric" required></label>
      <p>Usa os cardápios planejados salvos. Itens sem peso ficam fora da lista. Pesos no estado indicado, sem ajuste para cascas, aparas ou cocção. Fichas são desdobradas em ingredientes.</p><ul id="shopping-list"></ul></section>
      <section><details><summary>Cardápios anteriores sem data</summary>${days.map(day => `<h3>${day}</h3><ul>${state.menus[day].map(meal => `<li>${esc(meal.name)} · ${esc(meal.description)} · ${meal.kcal} kcal</li>`).join('')}</ul>`).join('')}</details></section>`;
    function update() {
      const effective = dinnerLinked ? withLinkedDinner(entries) : entries;
      effective.forEach((items, index) => {
        main.querySelector(`[data-vet="${index}"]`).textContent = nutrientLabel(totals(completeItems(items)));
      });
      if (dinnerLinked) {
        main.querySelector(`[data-meal="${dinnerIndex}"]`).innerHTML = entries[lunchIndex].length
          ? `<ul>${entries[lunchIndex].map(item => `<li>${esc(itemFood(item)?.name ?? item.recipe.name)}${Number.isFinite(grams(item)) && grams(item) > 0 ? ` · ${format(grams(item))} g` : ''}</li>`).join('')}</ul>`
          : '<p>O jantar acompanhará os itens adicionados ao almoço.</p>';
      }
      const all = effective.flat();
      const complete = completeItems(all);
      main.querySelector('#daily-vet').textContent = 'Dia · ' + nutrientLabel(totals(complete)) +
        (complete.length < all.length ? ' · Total parcial, há medidas pendentes.' : '');
    }
    const dialog = main.querySelector('#menu-food-dialog');
    let addFood;
    if (dialog) {
      const form = dialog.querySelector('form');
      const error = dialog.querySelector('.menu-food-error');
      addFood = (name, select) => {
        form.reset();
        error.textContent = '';
        form.elements.name.value = name.slice(0, 100);
        dialog.showModal();
        form.onsubmit = event => {
          event.preventDefault();
          let food;
          try {food = readCustomFood(form);} catch (issue) {error.textContent = issue.message; return;}
          if (customFoods.length >= 2000) {error.textContent = 'Limite de 2.000 alimentos locais.'; return;}
          customFoods.push(food);
          newFoods.push(food);
          dialog.close();
          select(food);
        };
      };
      dialog.querySelector('[data-cancel-food]').onclick = () => dialog.close();
    }
    entries.forEach((items, index) => {
      if (dinnerLinked && index === dinnerIndex) return;
      main.querySelector(`[data-meal="${index}"]`)
        .append(itemEditor(items, customFoods, state.technicalRecipes ?? {}, weights, menuChanged, update, readonly, addFood, index === 0 || index === 1 || index === 3 || index === 5));
    });
    const linkControl = main.querySelector('#link-dinner');
    if (linkControl) linkControl.onchange = () => {
      dinnerLinks.set(key, linkControl.checked);
      menuChanged();
      renderMenus(work.state, readonly, work);
    };
    update();
    const dateInput = main.querySelector('#menu-date');
    const phaseInput = main.querySelector('#menu-phase');
    const history = main.querySelector('#menu-history');
    const menuForm = main.querySelector('#dated-menu-form');
    const saveStatus = main.querySelector('#weekly-save-status');
    phaseInput.value = phase;

    function updateHistory() {
      const weeks = new Set(Object.keys(work.state.datedMenus ?? {}).map(day => weekDates(day)[0]));
      history.replaceChildren(new Option('Selecionar semana', ''), ...[...weeks].sort().reverse()
        .map(monday => new Option(weekLabel(monday), monday)));
      history.value = weeks.has(dates[0]) ? dates[0] : '';
      for (const button of main.querySelectorAll('[data-date]')) {
        const day = button.dataset.date;
        const saved = Boolean(work.state.datedMenus?.[day]?.[edition]);
        button.textContent = days[dates.indexOf(day)] + ' ' + dateLabel(day).slice(0, 5) + (saved ? ' •' : '');
      }
    }

    function scheduleSave() {
      clearTimeout(work.timer);
      work.timer = setTimeout(() => {
        if (menuForm.isConnected && !dialog?.open) saveWeek(false);
      }, 1200);
    }

    function menuChanged() {
      touched.add(key);
      markDirty();
      saveStatus.textContent = 'Alterações aguardando salvamento automático.';
      scheduleSave();
    }

    async function saveWeek(manual) {
      if (readonly) return true;
      if (work.saving || !menuForm.isConnected) return false;
      clearTimeout(work.timer);
      if (!manual && !touched.size) return true;
      const writes = new Map([...touched].map(key => [key, drafts.get(key)]));
      if (manual) writes.set(key, entries);
      try {
        for (const [key, items] of writes) {
          try { (dinnerLinks.get(key) ? withLinkedDinner(items) : items).forEach(meal => validateItems(meal, true)); }
          catch { throw Error(`Revise as quantidades e aprove as medidas pendentes de ${dateLabel(key.split('/')[0])}.`); }
        }
      } catch (error) {
        saveStatus.textContent = error.message;
        if (manual) notify(error.message);
        return false;
      }
      work.saving = true;
      saveStatus.textContent = 'Salvando no cofre…';
      try {
        const ok = await persist(next => {
          weights.commit(next);
          if (newFoods.length) {
            next.customFoods ??= [];
            next.customFoods.push(...newFoods);
          }
          next.datedMenus ??= {};
          if (manual) {
            for (const day of dates) {
              next.datedMenus[day] ??= {};
              next.datedMenus[day][edition] ??= meals.map(() => []);
            }
          }
          for (const [key, items] of writes) {
            const [day, phase] = key.split('/');
            next.datedMenus[day] ??= {};
            if (dinnerLinks.has(key)) next.datedMenus[day].dinnerLinked = dinnerLinks.get(key);
            next.datedMenus[day][phase] = dinnerLinks.get(key) ? items.map((meal, index) =>
              index === dinnerIndex ? storedMealItems(work.state, day, phase)[dinnerIndex] : meal) : items;
          }
        }, manual ? 'Cardápio salvo.' : '', saved => {
          work.state = saved;
          touched.clear();
          newFoods.length = 0;
          weights.saved();
          updateHistory();
          updateShopping();
        }, {renderAfter: false});
        saveStatus.textContent = ok ? 'Semana salva no cofre.' : 'Erro ao salvar. As alterações continuam abertas para nova tentativa.';
        if (!ok) markDirty();
        return ok;
      } finally { work.saving = false; }
    }

    flushMenu = () => menuForm.isConnected ? saveWeek(false) : Promise.resolve(true);
    if (touched.size) {
      saveStatus.textContent = 'Alterações aguardando salvamento automático.';
      scheduleSave();
    }
    updateHistory();
    dialog?.addEventListener('close', () => {if (touched.size) scheduleSave();});

    const switchDate = async next => {
      if (!validDate(next) || work.saving) { dateInput.value = day; return; }
      if (!dates.includes(next)) {
        if (!(await saveWeek(false)) && !discard()) { dateInput.value = day; updateHistory(); return; }
        date = next;
        renderMenus(work.state, readonly);
        return;
      }
      date = next;
      renderMenus(work.state, readonly, work);
    };
    dateInput.onchange = () => switchDate(dateInput.value);
    history.onchange = () => {if (history.value) switchDate(history.value);};
    main.querySelectorAll('[data-date]').forEach(button => button.onclick = () => switchDate(button.dataset.date));
    phaseInput.onchange = () => {
      if (work.saving) {phaseInput.value = edition; return;}
      phase = phaseInput.value;
      renderMenus(work.state, readonly, work);
    };
    bindBatchMeasures(menuForm, notify);
    menuForm.onsubmit = event => {
      event.preventDefault();
      saveWeek(true);
    };
    const showReport = async kind => {
      if (await saveWeek(false)) openWeekReport({date: day, phase: edition, kind, people});
      else notify('Conclua as medidas pendentes antes de abrir o relatório.');
    };
    main.querySelector('#kitchen-week').onclick = () => showReport('kitchen');
    main.querySelector('#pdf-week').onclick = () => showReport('weekly');
    const peopleInput = main.querySelector('#shopping-people');
    const list = main.querySelector('#shopping-list');
    function updateShopping() {
      if (!peopleInput.validity.valid || !Number.isInteger(peopleInput.valueAsNumber)) {
        list.innerHTML = '<li>Informe um número inteiro de pessoas entre 1 e 10.000.</li>';
        return;
      }
      people = peopleInput.valueAsNumber;
      list.innerHTML = shoppingList(work.state, dates, people).map(row =>
        `<li>${esc(row.name)} · ${format(row.weight)} g</li>`).join('') || '<li>Nenhum item planejado nesta semana.</li>';
    }
    peopleInput.oninput = updateShopping;
    updateShopping();
  }

  function renderRecipes(state, readonly) {
    const weights = measureDraft(state);
    const recipes = state.technicalRecipes ?? {};
    const draft = structuredClone(recipes[recipeId] ?? {name: '', instructions: '', portions: 1, yieldGrams: '', items: []});
    main.innerHTML = `<h1>Fichas técnicas</h1>
      <section><label>Ficha<select id="technical-recipe"><option value="">Nova ficha</option>${Object.entries(recipes).map(([id, recipe]) =>
        `<option value="${id}" ${id === recipeId ? 'selected' : ''}>${esc(recipe.name)}</option>`).join('')}</select></label>
      <form id="technical-form"><fieldset ${readonly ? 'disabled' : ''}><legend>Preparação</legend>
        <label>Nome<input name="name" required maxlength="100" value="${esc(draft.name)}"></label>
        <label>Modo de preparo<textarea name="instructions" maxlength="5000">${esc(draft.instructions)}</textarea></label>
        <div class="nutrition-controls"><label>Rendimento final (g)<input name="yieldGrams" required type="number" min="0.001" max="100000" step="any" inputmode="decimal" value="${draft.yieldGrams}"></label>
        <label>Número de porções<input name="portions" required type="number" min="1" max="1000" inputmode="numeric" value="${draft.portions}"></label></div>
        <h2>Ingredientes</h2>${measureHelp}<div id="recipe-items"></div>
        <p id="portion-vet" class="nutrition-total" aria-live="polite"></p><button type="button" class="secondary" data-batch-measures>Aprovar e guardar medidas deste formulário</button><button>Salvar ficha técnica</button>
      </fieldset></form>${source}</section>
      <section><details><summary>Receitas anteriores</summary>${(state.recipes ?? []).map(recipe =>
        `<article><h3>${esc(recipe.name)}</h3><p>${esc(recipe.ingredients)}</p><p>${esc(recipe.instructions)}</p><p>${recipe.portions} porções · ${format(recipe.kcal / recipe.portions)} kcal informadas por porção</p></article>`).join('') || '<p>Nenhuma receita anterior.</p>'}</details></section>`;
    const form = main.querySelector('#technical-form');
    if (!readonly) bindBatchMeasures(form, notify);
    function update() {
      const portions = form.elements.portions.valueAsNumber;
      const yieldGrams = form.elements.yieldGrams.valueAsNumber;
      const output = main.querySelector('#portion-vet');
      output.textContent = portions > 0 && yieldGrams > 0
        ? `Por porção (${format(yieldGrams / portions)} g) · ${nutrientLabel(totals(completeItems(draft.items), portions))}`
        : 'Informe rendimento e número de porções.';
    }
    main.querySelector('#recipe-items').append(itemEditor(draft.items, state.customFoods ?? [], {}, weights, markDirty, update, readonly));
    for (const name of ['name', 'instructions', 'yieldGrams', 'portions']) form.elements[name].oninput = () => { markDirty(); update(); };
    update();
    main.querySelector('#technical-recipe').onchange = event => {
      if (!discard()) { event.target.value = recipeId; return; }
      recipeId = event.target.value;
      renderRecipes(state, readonly);
    };
    form.onsubmit = async event => {
      event.preventDefault();
      if (readonly) return;
      draft.name = form.elements.name.value.trim();
      draft.instructions = form.elements.instructions.value;
      draft.yieldGrams = form.elements.yieldGrams.valueAsNumber;
      draft.portions = form.elements.portions.valueAsNumber;
      try { validateRecipe(draft); } catch (error) { return notify(error.message); }
      const id = recipeId || crypto.randomUUID();
      await persist(next => {
        weights.commit(next);
        next.technicalRecipes ??= {};
        next.technicalRecipes[id] = draft;
      }, 'Ficha técnica salva.', () => { recipeId = id; });
    };
  }
  function renderFoods(state, readonly) {
    const choices = foodChoices(state.customFoods ?? []);
    main.innerHTML = `<h1>Banco de alimentos</h1><section>
      <label>Buscar no catálogo<input id="catalog-search" type="search" autocomplete="off"></label>
      <p id="catalog-count" role="status"></p><ul id="catalog-list"></ul>
      <button type="button" class="secondary" id="catalog-more">Mostrar mais alimentos</button>${source}</section>
      <section ${readonly ? 'hidden' : ''}><h2>Cadastrar alimento</h2>
      <p>Informe os valores por 100 g de parte comestível e a fonte usada. O cadastro fica no cofre desta conta.</p>
      <form id="custom-food-form">${customFoodFields()}
      <button>Salvar alimento</button></form></section>`;

    const search = main.querySelector('#catalog-search');
    const list = main.querySelector('#catalog-list');
    const more = main.querySelector('#catalog-more');
    let limit = 30;
    function update() {
      const matches = searchCatalog(choices, search.value);
      main.querySelector('#catalog-count').textContent = `${matches.length} alimentos encontrados.`;
      list.innerHTML = matches.slice(0, limit).map(({name, detail, food}) =>
        `<li><strong>${esc(name)}</strong> · ${esc(detail)}<br>${nutrientLabel(food)} por 100 g</li>`).join('');
      more.hidden = matches.length <= limit;
    }
    search.oninput = () => {limit = 30; update();};
    more.onclick = () => {limit += 30; update();};
    update();
    const form = main.querySelector('#custom-food-form');
    form.oninput = markDirty;
    form.onsubmit = event => {
      event.preventDefault();
      if (readonly) return;
      let food;
      try {food = readCustomFood(form);} catch (error) {return notify(error.message);}
      persist(next => {
        next.customFoods ??= [];
        next.customFoods.push(food);
      }, 'Alimento salvo.');
    };
  }

  return {renderMenus, renderRecipes, renderFoods, reset, flushMenu: () => flushMenu?.() ?? Promise.resolve(true)};
}
