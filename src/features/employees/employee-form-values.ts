import type { EmployeeFormInput } from '@/schemas/employee.schema'
import type { EmployeeWithRelations } from '@/services/employees.service'
import { formatDate } from '@/utils/datetime'
import { formatDurationInput } from '@/utils/masks'

export const EMPTY_EMPLOYEE_FORM: EmployeeFormInput = {
  fullName: '',
  displayName: '',
  registrationCode: '',
  establishment: '',
  email: '',
  phone: '',
  departmentId: 'none',
  positionId: 'none',
  status: 'active',
  hireDate: '',
  terminationDate: '',
  contractWeekly: '44:00',
  color: '',
  profileId: 'none',
  notes: '',
}

export function employeeToFormValues(employee: EmployeeWithRelations): EmployeeFormInput {
  return {
    fullName: employee.full_name,
    displayName: employee.display_name ?? '',
    registrationCode: employee.registration_code ?? '',
    establishment: employee.establishment ?? '',
    email: employee.email ?? '',
    phone: employee.phone ?? '',
    departmentId: employee.department_id ?? 'none',
    positionId: employee.position_id ?? 'none',
    status: employee.status,
    hireDate: employee.hire_date ? formatDate(employee.hire_date) : '',
    terminationDate: employee.termination_date ? formatDate(employee.termination_date) : '',
    contractWeekly: formatDurationInput(employee.contract_weekly_minutes),
    color: employee.color ?? '',
    profileId: employee.profile_id ?? 'none',
    notes: employee.notes ?? '',
  }
}
