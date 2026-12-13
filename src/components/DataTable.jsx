import { useEffect, useMemo, useState } from 'react';
import { Search, ChevronLeft, ChevronRight } from 'lucide-react';

const PAGE_SIZE = 10;

export default function DataTable({ columns, rows = [], rowKey = '_id', loading = false, empty = 'موردی برای نمایش وجود ندارد.', search, onSearch, actions }) {
  const [page,setPage] = useState(1);
  const pageCount = Math.max(1,Math.ceil(rows.length/PAGE_SIZE));
  const visibleRows = useMemo(() => rows.slice((page-1)*PAGE_SIZE,page*PAGE_SIZE),[rows,page]);

  useEffect(() => { setPage(1); },[rows,search]);

  useEffect(() => {
    if(page>pageCount)setPage(pageCount);
  },[page,pageCount]);

  const from = rows.length ? (page-1)*PAGE_SIZE+1 : 0;
  const to = Math.min(page*PAGE_SIZE,rows.length);

  return (
    <div className="table-card">
      {(search !== undefined || actions) && <div className="table-toolbar">
        {search !== undefined && <label className="table-search"><Search size={16} /><input value={search} onChange={event => onSearch?.(event.target.value)} placeholder="جستجو..." /></label>}
        {actions}
      </div>}
      <div className="table-scroll">
        <table className="data-table">
          <thead><tr>{columns.map(column => <th key={column.key}>{column.label}</th>)}</tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={columns.length} className="table-message"><span className="spinner" />در حال دریافت اطلاعات...</td></tr>
              : rows.length === 0 ? <tr><td colSpan={columns.length} className="table-message">{empty}</td></tr>
                : visibleRows.map((row,index) => <tr key={row[rowKey] || row.id || index}>
                  {columns.map(column => <td key={column.key}>{column.render ? column.render(row) : (row[column.key] ?? '—')}</td>)}
                </tr>)}
          </tbody>
        </table>
      </div>
      <div className="table-foot">
        <span>نمایش {new Intl.NumberFormat('fa-IR').format(from)} تا {new Intl.NumberFormat('fa-IR').format(to)} از {new Intl.NumberFormat('fa-IR').format(rows.length)} مورد دریافت‌شده</span>
        {pageCount>1&&<div className="table-pagination" dir="ltr">
          <button type="button" className="icon-button" aria-label="صفحه قبل" disabled={page<=1} onClick={()=>setPage(value=>Math.max(1,value-1))}><ChevronLeft size={16}/></button>
          <span>{new Intl.NumberFormat('fa-IR').format(page)} / {new Intl.NumberFormat('fa-IR').format(pageCount)}</span>
          <button type="button" className="icon-button" aria-label="صفحه بعد" disabled={page>=pageCount} onClick={()=>setPage(value=>Math.min(pageCount,value+1))}><ChevronRight size={16}/></button>
        </div>}
        <span>اطلاعات از سرور کسب‌وکار</span>
      </div>
    </div>
  );
}
