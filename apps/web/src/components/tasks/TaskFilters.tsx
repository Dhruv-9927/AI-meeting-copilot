// Adapted from Vidhu's feat/task-management-ui reusable filters.
export default function TaskFilters({search,filter,onSearchChange,onFilterChange}: {
  search: string; filter: string; onSearchChange: (value: string) => void; onFilterChange: (value: string) => void;
}) {
  const filters = [["all","All actions"],["open","Open"],["done","Completed"],
    ["review","Needs review"],["unassigned","Unassigned"],["missing","Missing deadline"],["overdue","Overdue"]];
  return <div className="form-stack">
    <label>Search tasks<input type="search" placeholder="Search tasks, owners or meetings..."
      value={search} onChange={e => onSearchChange(e.target.value)}/></label>
    <div className="actions">{filters.map(([value,label]) => <button key={value}
      aria-pressed={filter === value} className={filter === value ? "primary" : ""}
      onClick={() => onFilterChange(value)}>{label}</button>)}</div>
  </div>;
}
