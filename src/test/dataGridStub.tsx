import type { ReactNode } from 'react';

// O @mui/x-data-grid importa um .css que o vitest não resolve.
interface StubRow { id: string }
interface StubColumn {
  field: string;
  type?: string;
  getActions?: (params: { row: StubRow }) => ReactNode[];
  renderCell?: (params: { row: StubRow }) => ReactNode;
}

export const GridActionsCellItem = ({ label, onClick }: { label: string; onClick?: () => void }) => (
  <button onClick={onClick}>{label}</button>
);

export const DataGrid = ({ rows, columns }: { rows: StubRow[]; columns: StubColumn[] }) => (
  <div>
    {rows.map(row => (
      <div key={row.id} data-testid={`row-${row.id}`}>
        {columns.map(column => (
          <div key={column.field}>
            {column.type === 'actions' ? column.getActions?.({ row }) : column.renderCell?.({ row })}
          </div>
        ))}
      </div>
    ))}
  </div>
);
