"use client";

import Image from "next/image";

interface TableSearchProps {
  onChange?: (value: string) => void;
  placeholder?: string;
  value?: string;
}

const TableSearch = ({ onChange, placeholder = "Search...", value = "" }: TableSearchProps) => {
  return (
    <div className="w-full md:w-auto flex items-center gap-2 text-xs rounded-full ring-[1.5px] ring-gray-300 px-2">
      <Image src="/search.png" alt="" width={14} height={14} />
      <input
        type="text"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        className="w-[200px] p-2 bg-transparent outline-none"
      />
    </div>
  );
};

export default TableSearch;
