import { get } from '../api.js';
import { esc, fmtDate, icon, qs } from '../ui.js';

export async function render(root, ctx) {
  const id = Number(ctx.params[0]);
  const data = await get(`/api/certificates/${id}`);
  const c = data.certificate;
  const isDiploma = c.type === 'diploma';
  const isQualification = c.type === 'qualification';
  const title = isDiploma ? c.program_title : (c.program_title || c.course_title);
  ctx?.setTitle(isDiploma ? 'Диплом' : isQualification ? 'Удостоверение' : 'Сертификат', c.number);
  const verifyUrl = `${location.origin}/verify/${encodeURIComponent(c.number)}`;

  root.innerHTML = `
    <div class="page-head no-print">
      <div>
        <div class="eyebrow">Документ об обучении</div>
        <div class="h1" style="margin-top:8px">${isDiploma ? 'Диплом MBA' : isQualification ? 'Удостоверение о повышении квалификации' : 'Сертификат'}</div>
        <div class="sub">№ ${esc(c.number)} · выдан ${fmtDate(c.issued_at, { year: true })} · проверка по QR-коду</div>
      </div>
      <div class="row">
        <a class="btn btn-ghost" href="#/documents">${icon('arrow-left', 15)} Документы</a>
        ${c.fileUrl ? `<a class="btn btn-primary" href="${esc(c.fileUrl)}" target="_blank" rel="noopener">${icon('download', 15)} Скачать PDF</a>` : ''}
        <a class="btn btn-ghost" href="/verify/${encodeURIComponent(c.number)}" target="_blank" rel="noopener">${icon('shield', 15)} Верификация</a>
        <button class="btn btn-primary" id="print-cert">${icon('printer', 15)} Печать / PDF</button>
      </div>
    </div>

    <div class="cert-stage">
      <div class="certificate" id="certificate">
        <div class="cert-head">
          <div class="cert-brand">ICMC<span>BUSINESS SCHOOL · EST. 2018</span></div>
          <div class="cert-type">${isDiploma ? 'Диплом о профессиональной переподготовке' : isQualification ? 'Удостоверение о повышении квалификации' : 'Сертификат об обучении'}<b>${esc(c.number)}</b></div>
        </div>
        <div class="cert-title">
          <div class="pre">Бизнес-школа ICMC · Москва</div>
          <h1>${isDiploma ? 'ДИПЛОМ' : isQualification ? 'УДОСТОВЕРЕНИЕ' : 'СЕРТИФИКАТ'}</h1>
        </div>
        <div class="cert-name">
          <div class="n">${esc(c.user_name)}</div>
          <div class="line"></div>
        </div>
        <div class="cert-text">
          ${isDiploma
            ? `награждается за успешное освоение программы профессиональной переподготовки <b>«${esc(title)}»</b> объёмом ${isDiploma ? '480' : '24'} академических часов и защиту итогового проекта с оценкой <b>${c.grade || 5}/5</b>.`
            : isQualification
              ? `награждается за успешное освоение программы повышения квалификации <b>«${esc(title)}»</b> и выполнение итогового практического задания с оценкой <b>${c.grade || 5}/5</b>.`
              : `награждается за успешное освоение курса <b>«${esc(title)}»</b> и выполнение итогового практического задания с оценкой <b>${c.grade || 5}/5</b>.`}
        </div>
        <div class="cert-seal">ICMC<b>MBA</b>PROFESSIONAL</div>
        <div class="cert-bottom">
          <div class="cert-sign">
            <div class="sig">Е. Ковалёва</div>
            <div>Руководитель Бизнес-школы ICMC</div>
          </div>
          <div style="display:flex;align-items:flex-end;gap:22px">
            <div class="cert-meta">
              Дата выдачи: ${fmtDate(c.issued_at, { year: true })}<br>
              Регистрационный номер: ${esc(c.number)}<br>
              Проверка: ${esc(verifyUrl)}
            </div>
            <div class="cert-qr" id="cert-qr"></div>
          </div>
        </div>
      </div>
      <div class="tiny muted no-print">Документ сформирован автоматически и подписан электронной подписью. Проверить подлинность можно по номеру или QR-коду.</div>
    </div>`;

  try {
    if (typeof qrcode === 'function') {
      const qr = qrcode(0, 'M');
      qr.addData(verifyUrl);
      qr.make();
      qs('#cert-qr', root).innerHTML = qr.createSvgTag({ cellSize: 3, margin: 0, scalable: true });
    }
  } catch (err) {
    console.warn('QR generation failed', err);
  }

  qs('#print-cert', root)?.addEventListener('click', () => window.print());
}
