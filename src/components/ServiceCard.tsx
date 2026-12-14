import React from 'react';
import { motion } from 'framer-motion';
import { AgritechModuleInfo } from '../types';
import { ChevronRight, Sprout } from 'lucide-react';

interface AgritechModuleCardProps {
  department: AgritechModuleInfo;
  onSelectDepartment: (code: string) => void;
}

export const AgritechModuleCard: React.FC<AgritechModuleCardProps> = ({
  department,
  onSelectDepartment,
}) => {
  return (
    <motion.div
      whileHover={{ y: -3, scale: 1.01 }}
      transition={{ type: 'spring', stiffness: 300, damping: 20 }}
      onClick={() => onSelectDepartment(department.code)}
      className="group cursor-pointer rounded-2xl bg-white border border-slate-200 p-4 shadow-xs hover:border-emerald-300 hover:shadow-md transition-all duration-200 flex flex-col justify-between"
    >
      <div>
        <div className="flex items-center justify-between mb-2">
          <div className="w-11 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 font-bold text-[11px]">
            {department.code}
          </div>

          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 border border-slate-200 text-slate-600 uppercase">
            HAL Module
          </span>
        </div>

        <h3 className="text-sm font-bold text-slate-900 group-hover:text-emerald-700 transition-colors">
          {department.name}
        </h3>

        <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
          {department.description}
        </p>

        <div className="mt-2.5 inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-100">
          <Sprout className="w-3 h-3" />
          <span>{department.exampleMetric}</span>
        </div>
      </div>

      <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-emerald-600">
        <span>Ask Payal</span>
        <ChevronRight className="w-3.5 h-3.5 transform group-hover:translate-x-1 transition-transform" />
      </div>
    </motion.div>
  );
};

export const BISDepartmentCard = AgritechModuleCard;
export const ServiceCard = AgritechModuleCard;
