# BisdakTime

BisdakTime is a browser-based employee attendance app for Bisdak VapeShop. It uses HTML, CSS, JavaScript, and IndexedDB in the current browser.

## Start the app

1. Open the `DTR APP` folder in VS Code.
2. Start `index.html` with the Live Server extension. Use a local server instead of opening the HTML file directly so IndexedDB and Web Crypto are available.
3. On first launch, create the first admin account. If there are employee accounts but no active admin, the sign-in page offers Admin setup; use a new Employee ID. Existing employee and attendance records are kept.
4. Sign in to manage employees, branches, schedules, attendance, reports, and backups.

## Included

- Splash screen with separate Employee and Admin sign-in portals, plus first-admin setup.
- Employees can create Employee accounts from the sign-in page; Admin and Manager accounts are managed by an Admin.
- Admins can delete non-Admin employee profiles and logins; historical attendance, payment confirmations, and audit history are retained.
- Admin, manager, and employee roles. Managers are limited to their assigned branch.
- Employee and branch records, plus shift schedules for Monday through Sunday.
- Time In and Time Out. Active shifts can’t be started twice.
- Employees and Managers can manually enter their own attendance date and times from the dashboard; entries are audited.
- Employees can change their assigned location from the dashboard; new attendance uses the new location and existing records stay unchanged.
- Users can update their display name from Profile; the linked employee record is kept in sync.
- Users can upload a profile picture from Profile; it replaces the initial avatar throughout the app.
- Employees can mark pay received for the selected date in Attendance; paid rows are dimmed.
- Employees can delete their own attendance record for the selected date; deletions are audited.
- Admin attendance overview with employee names, daily status, and time records across branches.
- DTR reports with date and branch filters, total hours, CSV download, and printing.
- JSON backup and restore from Settings.

## Storage

Records stay in IndexedDB in the browser on the device where the app is used. Manolo and Damilag do not share live data through this version. Download and keep backups regularly to protect or move records.

The attendance summary on the dashboard is calculated from employee records and attendance entered in this browser. Admin setup appears on first launch or whenever this browser has no active admin account; setting one up keeps existing records. Additional accounts are created under Employees.
