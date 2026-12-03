import {days, meals, validDate} from './domain.js';
import {grams, ingredientList, itemFood, localDate, mealItems, totals, weekDates} from './nutrition.js';

const fmt = date => date.split('-').reverse().join('/');
const decimal = new Intl.NumberFormat('pt-BR', {maximumFractionDigits: 2});
const num = value => decimal.format(value);
const kilograms = new Intl.NumberFormat('pt-BR', {maximumFractionDigits: 3});
const quantityLabel = weight => weight >= 1000 ? `${kilograms.format(weight / 1000)} kg` : `${num(weight)} g`;
const longDate = new Intl.DateTimeFormat('pt-BR', {dateStyle: 'long', timeZone: 'UTC'});
const hasPendingWeight = item => !Number.isFinite(grams(item)) || grams(item) <= 0 ||
  item.recipe?.items.some(entry => !Number.isFinite(grams(entry)) || grams(entry) <= 0);

export function renderReports(main, state, esc, selected, selection = {}) {
  main.innerHTML = `<h1>Relatórios</h1><section class="report-controls">
    <label>Relatório<select id="report-kind">
      <option value="individual">Evolução individual</option><option value="weekly">Cardápio semanal nutricional</option><option value="kitchen">Cardápio para a cozinha</option>
    </select></label>
    <label id="report-person-field">Pessoa acompanhada<select id="report-person">
      ${state.children.map(person => `<option value="${esc(person.id)}"${person.id === selected ? ' selected' : ''}>${esc(person.name)}</option>`).join('')}
    </select></label>
    <div class="nutrition-controls" id="report-menu-fields" hidden>
      <label>Data da semana<input id="report-date" type="date" value="${selection.date ?? localDate()}"></label>
      <label>Registro<select id="report-phase"><option value="planned">Planejado</option><option value="served">Realizado</option></select></label>
      <label id="report-people-field" hidden>Pessoas para a lista de ingredientes<input id="report-people" type="number" inputmode="numeric" min="1" max="10000" required value="${selection.people ?? 30}"></label>
    </div>
    <p>Na janela de impressão, escolha “Salvar como PDF” para gerar um arquivo. O PDF e a impressão ficam fora do cofre.</p>
    <button type="button" id="report-print">Imprimir / salvar PDF</button>
  </section><section id="print-report" aria-label="Prévia do relatório"></section>`;

  const kind = main.querySelector('#report-kind');
  const individual = main.querySelector('#report-person-field');
  const menu = main.querySelector('#report-menu-fields');
  const personSelect = main.querySelector('#report-person');
  const dateInput = main.querySelector('#report-date');
  const phaseInput = main.querySelector('#report-phase');
  const peopleField = main.querySelector('#report-people-field');
  const peopleInput = main.querySelector('#report-people');
  const print = main.querySelector('#report-print');
  const preview = main.querySelector('#print-report');
  const heading = '<p class="report-brand">Nutrir · Casa de Acolhimento · Ambiente de demonstração</p>';

  kind.value = selection.kind ?? 'individual';
  phaseInput.value = selection.phase ?? 'planned';

  function details(items) {
    if (!items.length) return '—';
    return `<ul>${items.map(item => {
      const name = itemFood(item)?.name ?? item.recipe.name;
      const weight = grams(item);
      return `<li>${esc(name)} · ${num(item.quantity)} ${esc(item.unit)}${Number.isFinite(weight) && weight > 0
        ? item.unit === 'g' ? '' : ` (${num(weight)} g)` : ' (peso pendente)'}</li>`;
    }).join('')}</ul>`;
  }

  function kitchenGrid(dates, phase, type, people) {
    const week = dates.slice(0, -1).map(date => mealItems(state, date, phase));
    const kitchenMeals = meals.map((name, index) => ({name, index}))
      .filter(({name}) => name !== 'Lanche da manhã' && name !== 'Ceia');
    const energy = items => {
      if (!items.length) return '—';
      const partial = items.some(hasPendingWeight);
      return `${partial ? '≥ ' : ''}${num(totals(items).kcal)} kcal${partial ? ' (parcial)' : ''}`;
    };
    const dailyItems = week.map(day => kitchenMeals.flatMap(({index}) => day[index]));
    const ingredients = dailyItems.map((items, index) => {
      const rows = ingredientList(items, people);
      const heading = `<h4>${days[index]} · ${fmt(dates[index])}</h4>`;
      const list = rows.length ? `<ul>${rows.map(row =>
        `<li>${esc(row.name)} · <strong>${quantityLabel(row.weight)}</strong></li>`).join('')}</ul>`
        : items.length ? '<p>Nenhum peso disponível.</p>' : '<p>Sem refeições registradas.</p>';
      return `<section class="ingredient-day">${heading}${list}
        ${items.some(hasPendingWeight) ? '<p>Lista parcial: há itens com peso pendente.</p>' : ''}</section>`;
    });
    const period = `${longDate.format(new Date(dates[0]))} a ${longDate.format(new Date(dates.at(-1)))}`;
    return `${heading}<h2>Cardápio da semana – ${period}</h2>
      <p>Cardápio para a cozinha · ${type} · Quantidades por pessoa</p>
      <table class="kitchen-grid"><thead><tr><th scope="col">Refeição</th>
        ${dates.map((date, i) => `<th scope="col">${days[i]}${i < 5 ? '-feira' : ''}<br>${fmt(date).slice(0, 5)}</th>`).join('')}
      </tr></thead><tbody>
        ${kitchenMeals.map(({name, index}, row) => `<tr><th scope="row">${name}</th>${week.map(day => {
          const items = day[index];
          return `<td>${details(items)}${items.length ? `<p class="meal-energy">VET: ${energy(items)}</p>` : ''}</td>`;
        }).join('')}${row === 0 ? `<td rowspan="${kitchenMeals.length}" class="missionary-day"><strong>Dia dos Missionários</strong></td>` : ''}</tr>`).join('')}
        <tr class="report-total"><th scope="row">VET diário</th>${dailyItems.map(items => `<td>${energy(items)}</td>`).join('')}<td>Sem cálculo nutricional</td></tr>
      </tbody></table>
      <p class="report-note">O VET diário soma as refeições desta grade com peso disponível. O traço indica ausência de itens registrados.</p>
      <section class="daily-ingredients"><h3>Lista diária de ingredientes · ${num(people)} ${people === 1 ? 'pessoa' : 'pessoas'}</h3>
        <p>${period} · ${type}. Pesos no estado descrito, sem ajuste para cascas, aparas ou cocção.</p>
        <div class="ingredient-days">${ingredients.join('')}
          <section class="ingredient-day"><h4>Domingo · ${fmt(dates.at(-1))}</h4><p>Dia dos Missionários.</p></section>
        </div></section>`;
  }

  function update() {
    const kitchen = kind.value === 'kitchen';
    preview.classList.toggle('kitchen-layout', kitchen);
    peopleField.hidden = !kitchen;
    peopleInput.disabled = !kitchen;
    individual.hidden = kind.value !== 'individual';
    menu.hidden = !individual.hidden;
    if (!individual.hidden) {
      const person = state.children.find(record => record.id === personSelect.value);
      print.disabled = !person;
      if (!person) {
        preview.innerHTML = '<p>Cadastre uma pessoa fictícia para emitir este relatório.</p>';
        return;
      }
      const entries = [...person.measurements].sort((a,b) => a.date.localeCompare(b.date));
      preview.innerHTML = `${heading}<h2>Evolução individual</h2>
        <p><strong>${esc(person.name)}</strong> · Nascimento em ${fmt(person.birth)}</p>
        <table><thead><tr><th scope="col">Data</th><th scope="col">Peso (kg)</th><th scope="col">Altura (cm)</th><th scope="col">IMC (kg/m²)</th></tr></thead>
        <tbody>${entries.map(entry => `<tr><td>${fmt(entry.date)}</td><td>${num(entry.weight)}</td><td>${num(entry.height)}</td><td>${num(entry.weight / (entry.height / 100) ** 2)}</td></tr>`).join('') ||
          '<tr><td colspan="4">Sem avaliações registradas.</td></tr>'}</tbody></table>
        <p>Registro de medidas, sem classificação antropométrica automática.</p>`;
      return;
    }
    print.disabled = !validDate(dateInput.value);
    if (print.disabled) {
      preview.innerHTML = '<p>Selecione uma data válida.</p>';
      return;
    }
    const dates = weekDates(dateInput.value);
    const phase = phaseInput.value;
    const type = phase === 'planned' ? 'Planejado' : 'Realizado';
    if (kitchen) {
      print.disabled = !peopleInput.validity.valid;
      preview.innerHTML = print.disabled ? '<p>Informe o número de pessoas, entre 1 e 10.000.</p>'
        : kitchenGrid(dates, phase, type, peopleInput.valueAsNumber);
      return;
    }
    const headers = ['VET (kcal)', 'Proteínas (g)', 'Carboidratos (g)', 'Lipídios (g)'];
    const cells = values => ['kcal','protein','carbs','fat'].map(key => `<td>${num(values[key])}</td>`).join('');
    preview.innerHTML = `${heading}<h2>Cardápio semanal nutricional · ${type}</h2>
      <p>${fmt(dates[0])} a ${fmt(dates.at(-1))} · Quantidades por pessoa</p>
      ${dates.map((date,index) => {
        const entries = mealItems(state,date,phase);
        const registered = state.datedMenus?.[date]?.[phase];
        const title = `<h3>${days[index]} · ${fmt(date)}</h3>`;
        if (!registered || !entries.some(items => items.length)) return `<section class="report-day">${title}<p>Sem refeições registradas.</p></section>`;
        const items = entries.flat();
        const incomplete = items.some(hasPendingWeight);
        return `<section class="report-day">${title}
          <table><thead><tr><th scope="col">Refeição</th><th scope="col">Alimentos e preparações</th>
            ${headers.map(header => `<th scope="col">${header}</th>`).join('')}</tr></thead>
          <tbody>${entries.map((items, meal) => `<tr><th scope="row">${meals[meal]}</th><td>${details(items)}</td>
            ${cells(totals(items))}</tr>`).join('')}
          <tr class="report-total"><th scope="row" colspan="2">Total do dia${incomplete ? ' (parcial)' : ''}</th>
            ${cells(totals(items))}</tr></tbody></table></section>`;
      }).join('')}`;

  }
  for (const input of [kind, personSelect, dateInput, phaseInput]) input.onchange = update;
  peopleInput.oninput = update;
  print.onclick = () => {if (!print.disabled) window.print();};
  update();
}
