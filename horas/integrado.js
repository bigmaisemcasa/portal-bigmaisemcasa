// Calculadora original, isolada no módulo do portal. Sem iframe e sem manipuladores inline.
(function () {
  const root = document.getElementById('painelHorasIntegrado');
  if (!root) return;
  const doc = {
    getElementById: (id) => root.querySelector('#' + id),
    querySelectorAll: (s) => root.querySelectorAll(s),
  };
  const JORNADA_NORMAL_MIN = 8 * 60 + 24; // 504 min (08h24)
  const ALMOCO_MINIMO_MIN = 90; // 01h30
  const ALMOCO_MAXIMO_MIN = 90; // 01h30
  const EXTRA_MAXIMA_MIN = 96; // 01h36
  const MINUTOS_DIA = 24 * 60; // 1440 min

  let intervaloAtalhoSelecionado = 90;

  function parseHoraParaMinutos(valor) {
    if (!valor || !valor.includes(':')) return null;
    const [hStr, mStr] = valor.split(':');
    const h = parseInt(hStr, 10);
    const m = parseInt(mStr, 10);
    if (isNaN(h) || isNaN(m)) return null;
    return h * 60 + m;
  }

  function formatarMinutosParaRelogio(totalMin, incluirSufixoDia = true) {
    if (totalMin === null || totalMin === undefined || isNaN(totalMin)) {
      return '--:--';
    }
    const ajustado = ((Math.round(totalMin) % MINUTOS_DIA) + MINUTOS_DIA) % MINUTOS_DIA;
    const h = Math.floor(ajustado / 60);
    const m = ajustado % 60;
    const sufixoDia = incluirSufixoDia && totalMin >= MINUTOS_DIA ? ' (+1d)' : '';
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}${sufixoDia}`;
  }

  function formatarDuracao(minutos, mostrarSinal = false) {
    if (minutos === null || minutos === undefined || isNaN(minutos)) {
      return '00h00';
    }
    const sinal = minutos < 0 ? '-' : mostrarSinal && minutos > 0 ? '+' : '';
    const abs = Math.abs(Math.round(minutos));
    const h = Math.floor(abs / 60);
    const m = abs % 60;
    return `${sinal}${String(h).padStart(2, '0')}h${String(m).padStart(2, '0')}`;
  }

  function diferencaMinutos(inicioMin, fimMin) {
    if (inicioMin === null || fimMin === null) return null;
    let diff = fimMin - inicioMin;
    if (diff < 0) diff += MINUTOS_DIA;
    return diff;
  }

  function atualizarBotoesAtalhoAlmoco(duracaoMin) {
    const botoes = doc.querySelectorAll('.btn-atalho-almoco');
    botoes.forEach((btn) => {
      const val = parseInt(btn.getAttribute('data-intervalo'), 10);
      if (duracaoMin !== null && val === duracaoMin) {
        btn.classList.add('ativo');
      } else {
        btn.classList.remove('ativo');
      }
    });
  }

  function preencherHoraAtual(idCampo) {
    const campo = doc.getElementById(idCampo);
    if (!campo) return;

    const agora = new Date();
    const hh = String(agora.getHours()).padStart(2, '0');
    const mm = String(agora.getMinutes()).padStart(2, '0');
    campo.value = `${hh}:${mm}`;

    if (idCampo === 'hora-saida-almoco') {
      aoAlterarSaidaAlmoco();
    } else if (idCampo === 'hora-volta-almoco') {
      aoAlterarVoltaAlmocoManual();
    } else {
      calcularHoras();
    }
  }

  function aplicarIntervaloAlmoco(duracaoMin) {
    intervaloAtalhoSelecionado = duracaoMin;
    atualizarBotoesAtalhoAlmoco(duracaoMin);

    const saidaAlmocoMin = parseHoraParaMinutos(doc.getElementById('hora-saida-almoco').value);
    if (saidaAlmocoMin === null) {
      alert('Informe primeiro o horário de saída para o almoço.');
      return;
    }

    const voltaMin = saidaAlmocoMin + duracaoMin;
    doc.getElementById('hora-volta-almoco').value = formatarMinutosParaRelogio(voltaMin, false);

    calcularHoras();
  }

  function aoAlterarSaidaAlmoco() {
    const saidaAlmocoMin = parseHoraParaMinutos(doc.getElementById('hora-saida-almoco').value);
    if (saidaAlmocoMin !== null && intervaloAtalhoSelecionado !== null) {
      const voltaMin = saidaAlmocoMin + intervaloAtalhoSelecionado;
      doc.getElementById('hora-volta-almoco').value = formatarMinutosParaRelogio(voltaMin, false);
    }
    calcularHoras();
  }

  function aoAlterarVoltaAlmocoManual() {
    const saidaAlmocoMin = parseHoraParaMinutos(doc.getElementById('hora-saida-almoco').value);
    const voltaAlmocoMin = parseHoraParaMinutos(doc.getElementById('hora-volta-almoco').value);
    const duracao = diferencaMinutos(saidaAlmocoMin, voltaAlmocoMin);
    if (duracao === 90) {
      intervaloAtalhoSelecionado = duracao;
    } else {
      intervaloAtalhoSelecionado = null;
    }
    atualizarBotoesAtalhoAlmoco(intervaloAtalhoSelecionado);
    calcularHoras();
  }

  function aoAlterarEntradaOuSaida() {
    calcularHoras();
  }

  function limparCamposHoras() {
    doc.getElementById('hora-entrada').value = '';
    doc.getElementById('hora-saida-almoco').value = '';
    doc.getElementById('hora-volta-almoco').value = '';
    doc.getElementById('hora-saida-real').value = '';
    intervaloAtalhoSelecionado = 90;
    atualizarBotoesAtalhoAlmoco(90);
    calcularHoras();
  }

  function exibirAlertaHoras(tipo, mensagem) {
    const box = doc.getElementById('alerta-regra-horas');
    if (!box) return;

    if (!mensagem) {
      box.style.display = 'none';
      box.className = 'alerta-horas';
      box.innerHTML = '';
      return;
    }

    box.style.display = 'block';
    box.className = `alerta-horas ${tipo}`;
    box.innerHTML = mensagem;
  }

  function calcularHoras() {
    const entradaMin = parseHoraParaMinutos(doc.getElementById('hora-entrada').value);
    const saidaAlmocoMin = parseHoraParaMinutos(doc.getElementById('hora-saida-almoco').value);
    const voltaAlmocoMin = parseHoraParaMinutos(doc.getElementById('hora-volta-almoco').value);
    const saidaRealMin = parseHoraParaMinutos(doc.getElementById('hora-saida-real').value);

    const elAlmoco = doc.getElementById('kpi-almoco');
    const elAlmocoStatus = doc.getElementById('kpi-almoco-status');
    const elSaidaNormal = doc.getElementById('kpi-saida-normal');
    const elSaidaMaxima = doc.getElementById('kpi-saida-maxima');
    const elSaldo = doc.getElementById('kpi-saldo-extra');
    const elSaldoStatus = doc.getElementById('kpi-saldo-status');
    const cardSaldo = doc.getElementById('card-kpi-saldo');
    const tbody = doc.getElementById('corpo-tabela-faixas-horas');

    const duracaoAlmoco = diferencaMinutos(saidaAlmocoMin, voltaAlmocoMin);
    const alertas = [];

    if (duracaoAlmoco !== null) {
      elAlmoco.textContent = formatarDuracao(duracaoAlmoco);
      if (duracaoAlmoco < ALMOCO_MINIMO_MIN) {
        elAlmocoStatus.textContent = 'Abaixo do padrão (01h30)';
        alertas.push(
          `<strong>Intervalo abaixo do permitido:</strong> O almoço está em <strong>${formatarDuracao(
            duracaoAlmoco
          )}</strong>. O padrão da jornada é <strong>01h30</strong>.`
        );
      } else if (duracaoAlmoco > ALMOCO_MAXIMO_MIN) {
        elAlmocoStatus.textContent = 'Acima do padrão (01h30)';
        alertas.push(
          `<strong>Intervalo acima do permitido:</strong> O almoço está em <strong>${formatarDuracao(
            duracaoAlmoco
          )}</strong>. O padrão da jornada é <strong>01h30</strong>.`
        );
      } else {
        elAlmocoStatus.textContent = 'Dentro do padrão (01h30)';
      }
    } else {
      elAlmoco.textContent = '--h--';
      elAlmocoStatus.textContent = 'Padrão: 01h30';
    }

    if (entradaMin !== null && saidaAlmocoMin !== null) {
      const primeiroTurno = diferencaMinutos(entradaMin, saidaAlmocoMin);
      if (primeiroTurno === 0 || primeiroTurno > 6 * 60) {
        alertas.push(
          `<strong>Verifique os horários:</strong> O período entre a entrada e a saída para almoço está em <strong>${formatarDuracao(
            primeiroTurno
          )}</strong>.`
        );
      }
    }

    if (entradaMin === null || duracaoAlmoco === null) {
      elSaidaNormal.textContent = '--:--';
      elSaidaMaxima.textContent = '--:--';
      elSaldo.textContent = '00h00';
      elSaldoStatus.textContent = 'Preencha entrada e almoço';
      cardSaldo.className = 'card-kpi';
      tbody.innerHTML = `
      <tr>
        <td colspan="5" style="text-align: center; color: #64748b; padding: 16px;">
          Preencha <strong>Entrada</strong>, <strong>Saída Almoço</strong> e <strong>Volta Almoço</strong> para ver os horários de saída.
        </td>
      </tr>
    `;
      exibirAlertaHoras(alertas.length ? 'aviso' : '', alertas.join('<br>'));
      return;
    }

    const saidaNormalMin = entradaMin + duracaoAlmoco + JORNADA_NORMAL_MIN;
    const saidaExtra30Min = saidaNormalMin + 30;
    const saidaExtra1hMin = saidaNormalMin + 60;
    const saidaExtra1h30Min = saidaNormalMin + 90;
    const saidaMaximaMin = saidaNormalMin + EXTRA_MAXIMA_MIN;

    elSaidaNormal.textContent = formatarMinutosParaRelogio(saidaNormalMin);
    elSaidaMaxima.textContent = formatarMinutosParaRelogio(saidaMaximaMin);

    let linhaSimuladaHtml = '';

    if (saidaRealMin !== null) {
      const tempoTotalPresenca = diferencaMinutos(entradaMin, saidaRealMin);
      const trabalhadoMin = tempoTotalPresenca - duracaoAlmoco;
      const saldoMin = trabalhadoMin - JORNADA_NORMAL_MIN;

      if (trabalhadoMin <= 0) {
        elSaldo.textContent = 'Inválido';
        elSaldoStatus.textContent = 'Saída antes da volta do almoço';
        cardSaldo.className = 'card-kpi kpi-cancelada';
        alertas.push(
          '<strong>Horário de saída inválido:</strong> A saída simulada resulta em tempo trabalhado menor ou igual a zero.'
        );
      } else if (saldoMin < 0) {
        elSaldo.textContent = formatarDuracao(saldoMin, true);
        elSaldoStatus.textContent = `Trabalhado: ${formatarDuracao(
          trabalhadoMin
        )} (falta ${formatarDuracao(Math.abs(saldoMin))})`;
        cardSaldo.className = 'card-kpi kpi-cancelada';
        alertas.push(
          `<strong>Jornada incompleta:</strong> Faltam <strong>${formatarDuracao(
            Math.abs(saldoMin)
          )}</strong> para completar as <strong>08h24</strong> diárias.`
        );
      } else if (saldoMin === 0) {
        elSaldo.textContent = '00h00';
        elSaldoStatus.textContent = 'Jornada exata (08h24)';
        cardSaldo.className = 'card-kpi kpi-concluida';
      } else if (saldoMin <= EXTRA_MAXIMA_MIN) {
        elSaldo.textContent = formatarDuracao(saldoMin, true);
        elSaldoStatus.textContent = `Válida • Trabalhado: ${formatarDuracao(trabalhadoMin)}`;
        cardSaldo.className = 'card-kpi kpi-andamento';
      } else {
        const excedente = saldoMin - EXTRA_MAXIMA_MIN;
        elSaldo.textContent = formatarDuracao(saldoMin, true);
        elSaldoStatus.textContent = `Excedeu ${formatarDuracao(excedente)} do máx.`;
        cardSaldo.className = 'card-kpi kpi-cancelada';
        alertas.push(
          `<strong>Limite de hora extra ultrapassado!</strong> Total extra de <strong>${formatarDuracao(
            saldoMin
          )}</strong> (ultrapassa em <strong>${formatarDuracao(
            excedente
          )}</strong> o máximo permitido de <strong>01h36</strong> por dia).`
        );
      }

      if (trabalhadoMin > 0) {
        const badgeSimulado =
          saldoMin < 0
            ? `<span class="badge badge-cancelada">Faltam ${formatarDuracao(
                Math.abs(saldoMin)
              )}</span>`
            : saldoMin === 0
              ? `<span class="badge badge-concluida">Jornada Normal</span>`
              : saldoMin <= EXTRA_MAXIMA_MIN
                ? `<span class="badge badge-andamento">Extra Permitida</span>`
                : `<span class="badge badge-cancelada">Acima de 01h36</span>`;

        linhaSimuladaHtml = `
        <tr class="linha-simulada-destaque">
          <td><strong>Saída Simulada</strong></td>
          <td>${formatarDuracao(trabalhadoMin)}</td>
          <td><strong>${formatarDuracao(saldoMin, true)}</strong></td>
          <td class="celula-saida-destaque">${formatarMinutosParaRelogio(saidaRealMin)}</td>
          <td>${badgeSimulado}</td>
        </tr>
      `;
      }
    } else {
      elSaldo.textContent = '00h00';
      elSaldoStatus.textContent = 'Opcional: informe a saída';
      cardSaldo.className = 'card-kpi';
    }

    const cenarios = [
      {
        titulo: 'Saída Normal',
        trabalhado: '08h24',
        extra: '00h00',
        saida: formatarMinutosParaRelogio(saidaNormalMin),
        obs: `<span class="badge badge-concluida">Sem hora extra</span>`,
      },
      {
        titulo: '+30 min Extra',
        trabalhado: '08h54',
        extra: '+00h30',
        saida: formatarMinutosParaRelogio(saidaExtra30Min),
        obs: `<span class="texto-obs-hora">30 min extras</span>`,
      },
      {
        titulo: '+1h00 Extra',
        trabalhado: '09h24',
        extra: '+01h00',
        saida: formatarMinutosParaRelogio(saidaExtra1hMin),
        obs: `<span class="texto-obs-hora">1 hora extra</span>`,
      },
      {
        titulo: '+1h30 Extra',
        trabalhado: '09h54',
        extra: '+01h30',
        saida: formatarMinutosParaRelogio(saidaExtra1h30Min),
        obs: `<span class="texto-obs-hora">1h30 extra</span>`,
      },
      {
        titulo: 'Saída Máxima (+1h36)',
        trabalhado: '10h00',
        extra: '+01h36',
        saida: formatarMinutosParaRelogio(saidaMaximaMin),
        obs: `<span class="badge badge-andamento">Limite diário</span>`,
      },
    ];

    tbody.innerHTML =
      linhaSimuladaHtml +
      cenarios
        .map(
          (c) => `
        <tr>
          <td><strong>${c.titulo}</strong></td>
          <td>${c.trabalhado}</td>
          <td>${c.extra}</td>
          <td class="celula-saida-destaque">${c.saida}</td>
          <td>${c.obs}</td>
        </tr>
      `
        )
        .join('');

    const temErroGrave = alertas.some(
      (a) =>
        a.includes('ultrapassado') ||
        a.includes('abaixo do permitido') ||
        a.includes('acima do permitido') ||
        a.includes('inválido')
    );
    exibirAlertaHoras(
      alertas.length ? (temErroGrave ? 'erro' : 'aviso') : '',
      alertas.join('<br>')
    );
  }

  async function copiarResumoHoras() {
    const entrada = doc.getElementById('hora-entrada').value || '--:--';
    const saidaAlm = doc.getElementById('hora-saida-almoco').value || '--:--';
    const voltaAlm = doc.getElementById('hora-volta-almoco').value || '--:--';
    const almoco = doc.getElementById('kpi-almoco').textContent;
    const saidaNormal = doc.getElementById('kpi-saida-normal').textContent;
    const saidaMaxima = doc.getElementById('kpi-saida-maxima').textContent;
    const saidaReal = doc.getElementById('hora-saida-real').value;
    const saldo = doc.getElementById('kpi-saldo-extra').textContent;

    const linhas = [
      'Cálculo de Horas - Bigmais em Casa',
    'Jornada a partir de 14/12/2026: 42h semanais • segunda a sexta • almoço 01h30',
      `Entrada: ${entrada} | Almoço: ${saidaAlm} às ${voltaAlm} (${almoco})`,
      `Saída Normal (08h24): ${saidaNormal}`,
      `Saída Máxima (+01h36 extra): ${saidaMaxima}`,
    ];

    if (saidaReal) {
      linhas.push(`Saída Simulada: ${saidaReal} (Saldo: ${saldo})`);
    }

    const texto = linhas.join('\n');
    const btn = doc.getElementById('btn-copiar-resumo');

    try {
      await navigator.clipboard.writeText(texto);
      if (btn) {
        const original = btn.textContent;
        btn.textContent = '✓ Copiado!';
        setTimeout(() => {
          btn.textContent = original;
        }, 2000);
      }
    } catch (e) {
      alert(texto);
    }
  }

  const eventos = [
    [
      'click',
      () => {
        limparCamposHoras();
      },
    ],
    [
      'click',
      () => {
        preencherHoraAtual('hora-entrada');
      },
    ],
    [
      'input',
      () => {
        aoAlterarEntradaOuSaida();
      },
    ],
    [
      'click',
      () => {
        preencherHoraAtual('hora-saida-almoco');
      },
    ],
    [
      'input',
      () => {
        aoAlterarSaidaAlmoco();
      },
    ],
    [
      'click',
      () => {
        preencherHoraAtual('hora-volta-almoco');
      },
    ],
    [
      'input',
      () => {
        aoAlterarVoltaAlmocoManual();
      },
    ],
    [
      'click',
      () => {
        preencherHoraAtual('hora-saida-real');
      },
    ],
    [
      'input',
      () => {
        aoAlterarEntradaOuSaida();
      },
    ],
    [
      'click',
      () => {
        aplicarIntervaloAlmoco(90);
      },
    ],
    [
      'click',
      () => {
        aplicarIntervaloAlmoco(90);
      },
    ],
    [
      'click',
      () => {
        aplicarIntervaloAlmoco(90);
      },
    ],
    [
      'click',
      () => {
        copiarResumoHoras();
      },
    ],
  ];
  for (const el of root.querySelectorAll('[data-horas-acao]')) {
    const [evento, fn] = eventos[Number(el.dataset.horasAcao)];
    el.addEventListener(evento, fn);
  }
  window.bigmaisHorasIntegrado = {
    abrir(retomar = null) {
      if (retomar) {
        for (const [id,k] of [['hora-entrada','entrada'],['hora-saida-almoco','saidaAlmoco'],['hora-volta-almoco','voltaAlmoco'],['hora-saida-real','saidaReal']])
          if (retomar[k]==='' || /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(retomar[k] || '')) doc.getElementById(id).value=retomar[k];
        if (retomar.intervalo === 'manual') intervaloAtalhoSelecionado = null;
        else {
          intervaloAtalhoSelecionado = 90;
          const saida = parseHoraParaMinutos(doc.getElementById('hora-saida-almoco').value);
          if (saida !== null) doc.getElementById('hora-volta-almoco').value = formatarMinutosParaRelogio(saida + 90, false);
        }
      }
      atualizarBotoesAtalhoAlmoco(intervaloAtalhoSelecionado);
      calcularHoras();
    },
    estadoNavegacao() {
      return {entrada:doc.getElementById('hora-entrada').value,saidaAlmoco:doc.getElementById('hora-saida-almoco').value,
        voltaAlmoco:doc.getElementById('hora-volta-almoco').value,saidaReal:doc.getElementById('hora-saida-real').value,
        intervalo:intervaloAtalhoSelecionado===null?'manual':String(intervaloAtalhoSelecionado)};
    },
    reset() {
      doc.getElementById('hora-entrada').value = '07:00';
      doc.getElementById('hora-saida-almoco').value = '11:30';
      doc.getElementById('hora-volta-almoco').value = '13:00';
      doc.getElementById('hora-saida-real').value = '';
      intervaloAtalhoSelecionado = 90;
      atualizarBotoesAtalhoAlmoco(90);
      calcularHoras();
    },
  };
})();
