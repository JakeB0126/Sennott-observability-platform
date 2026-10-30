import styles from './Explore.module.css';
export function EvidenceTable({label,headers,rows}){
 return <div className={styles.tableScroll} role="region" aria-label={`${label}; scroll horizontally when needed`} tabIndex={0}><table className={styles.dataTable} aria-label={label}><thead><tr>{headers.map((h,i)=><th key={i} scope="col">{h}</th>)}</tr></thead><tbody>{rows.map((row,i)=><tr key={i}>{row.map((cell,j)=><td key={j}>{cell}</td>)}</tr>)}</tbody></table></div>;
}
