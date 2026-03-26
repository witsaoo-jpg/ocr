// Configuration
const API_URL = "https://script.google.com/macros/s/AKfycbwrlB0zPeb6YLyK-Hf0Xm6o_EWj-xS32Q1rKVoYZWTZHgWyKW70M84qR4dfMLUJoMB94Q/exec";

// Global variables
let vehicles = [];
let maintenances = [];
let fuels = [];
let currentChart = null;
let settings = {
    distanceAlert: 5000,
    timeAlert: 6
};

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    loadSettings();
    loadData();
    setupEventListeners();
});

// Load settings from localStorage
function loadSettings() {
    const savedSettings = localStorage.getItem('carCareSettings');
    if (savedSettings) {
        settings = JSON.parse(savedSettings);
    }
    document.getElementById('distanceAlert').value = settings.distanceAlert;
    document.getElementById('timeAlert').value = settings.timeAlert;
}

// Save settings
function saveSettings() {
    settings.distanceAlert = parseInt(document.getElementById('distanceAlert').value);
    settings.timeAlert = parseInt(document.getElementById('timeAlert').value);
    localStorage.setItem('carCareSettings', JSON.stringify(settings));
    alert('บันทึกการตั้งค่าเรียบร้อย');
    loadData(); // Reload to update alerts
}

// Load all data from API
async function loadData() {
    showLoading();
    try {
        await Promise.all([
            loadVehicles(),
            loadMaintenances(),
            loadFuels()
        ]);
        updateDashboard();
        updateVehiclesGrid();
        updateMaintenanceList();
        updateFuelList();
        updateExpenseList();
        updateFilters();
        updateAlerts();
        hideLoading();
    } catch (error) {
        console.error('Error loading data:', error);
        hideLoading();
        showNotification('เกิดข้อผิดพลาดในการโหลดข้อมูล', 'error');
    }
}

// Load vehicles
async function loadVehicles() {
    try {
        const response = await fetch(`${API_URL}?action=getVehicles`);
        const data = await response.json();
        vehicles = data.data || [];
    } catch (error) {
        console.error('Error loading vehicles:', error);
        vehicles = [];
    }
}

// Load maintenances
async function loadMaintenances() {
    try {
        const response = await fetch(`${API_URL}?action=getMaintenance`);
        const data = await response.json();
        maintenances = data.data || [];
    } catch (error) {
        console.error('Error loading maintenances:', error);
        maintenances = [];
    }
}

// Load fuels
async function loadFuels() {
    try {
        const response = await fetch(`${API_URL}?action=getFuel`);
        const data = await response.json();
        fuels = data.data || [];
    } catch (error) {
        console.error('Error loading fuels:', error);
        fuels = [];
    }
}

// Add vehicle
async function addVehicle(vehicleData) {
    try {
        const response = await fetch(API_URL, {
            method: 'POST',
            body: JSON.stringify({
                action: 'addVehicle',
                data: vehicleData
            })
        });
        const result = await response.json();
        if (result.success) {
            await loadVehicles();
            updateDashboard();
            updateVehiclesGrid();
            updateFilters();
            showNotification('เพิ่มรถเรียบร้อย', 'success');
            return true;
        }
        return false;
    } catch (error) {
        console.error('Error adding vehicle:', error);
        showNotification('เกิดข้อผิดพลาด', 'error');
        return false;
    }
}

// Add maintenance
async function addMaintenance(maintenanceData) {
    try {
        const response = await fetch(API_URL, {
            method: 'POST',
            body: JSON.stringify({
                action: 'addMaintenance',
                data: maintenanceData
            })
        });
        const result = await response.json();
        if (result.success) {
            await loadMaintenances();
            updateDashboard();
            updateMaintenanceList();
            updateExpenseList();
            showNotification('เพิ่มรายการบำรุงรักษาเรียบร้อย', 'success');
            return true;
        }
        return false;
    } catch (error) {
        console.error('Error adding maintenance:', error);
        showNotification('เกิดข้อผิดพลาด', 'error');
        return false;
    }
}

// Add fuel
async function addFuel(fuelData) {
    try {
        const response = await fetch(API_URL, {
            method: 'POST',
            body: JSON.stringify({
                action: 'addFuel',
                data: fuelData
            })
        });
        const result = await response.json();
        if (result.success) {
            await loadFuels();
            updateDashboard();
            updateFuelList();
            updateExpenseList();
            showNotification('บันทึกการเติมน้ำมันเรียบร้อย', 'success');
            return true;
        }
        return false;
    } catch (error) {
        console.error('Error adding fuel:', error);
        showNotification('เกิดข้อผิดพลาด', 'error');
        return false;
    }
}

// Update Dashboard
function updateDashboard() {
    document.getElementById('totalVehicles').textContent = vehicles.length;
    
    // Calculate due maintenance
    const dueCount = calculateDueMaintenance();
    document.getElementById('dueMaintenance').textContent = dueCount;
    
    // Calculate total expenses
    const totalExpense = calculateTotalExpense();
    document.getElementById('totalExpenses').textContent = totalExpense.toLocaleString();
    
    // Update chart
    updateExpenseChart();
    
    // Update recent activities
    updateRecentActivities();
}

// Calculate due maintenance
function calculateDueMaintenance() {
    let dueCount = 0;
    vehicles.forEach(vehicle => {
        const lastMaintenance = maintenances
            .filter(m => m.Vehicle_ID == vehicle.ID)
            .sort((a, b) => new Date(b.วันที่) - new Date(a.วันที่))[0];
        
        if (lastMaintenance) {
            const lastDate = new Date(lastMaintenance.วันที่);
            const monthsDiff = (new Date() - lastDate) / (1000 * 60 * 60 * 24 * 30);
            if (monthsDiff >= settings.timeAlert) {
                dueCount++;
            }
        }
    });
    return dueCount;
}

// Calculate total expense
function calculateTotalExpense() {
    let total = 0;
    maintenances.forEach(m => total += parseFloat(m.ค่าใช้จ่าย) || 0);
    fuels.forEach(f => total += parseFloat(f.จำนวนเงิน) || 0);
    return total;
}

// Update expense chart
function updateExpenseChart() {
    const ctx = document.getElementById('expenseChart').getContext('2d');
    const monthlyData = getMonthlyExpenseData();
    
    if (currentChart) {
        currentChart.destroy();
    }
    
    currentChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: monthlyData.labels,
            datasets: [{
                label: 'ค่าใช้จ่าย (บาท)',
                data: monthlyData.values,
                backgroundColor: 'rgba(102, 126, 234, 0.5)',
                borderColor: 'rgba(102, 126, 234, 1)',
                borderWidth: 1
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            scales: {
                y: {
                    beginAtZero: true
                }
            }
        }
    });
}

// Get monthly expense data
function getMonthlyExpenseData() {
    const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    const monthlyTotals = new Array(12).fill(0);
    
    const allExpenses = [
        ...maintenances.map(m => ({ date: m.วันที่, amount: parseFloat(m.ค่าใช้จ่าย) || 0 })),
        ...fuels.map(f => ({ date: f.วันที่, amount: parseFloat(f.จำนวนเงิน) || 0 }))
    ];
    
    allExpenses.forEach(expense => {
        const date = new Date(expense.date);
        const month = date.getMonth();
        monthlyTotals[month] += expense.amount;
    });
    
    return {
        labels: months,
        values: monthlyTotals
    };
}

// Update vehicles grid
function updateVehiclesGrid() {
    const grid = document.getElementById('vehiclesGrid');
    if (!grid) return;
    
    if (vehicles.length === 0) {
        grid.innerHTML = '<div class="loading"><i class="fas fa-spinner"></i> ไม่มีข้อมูลรถ</div>';
        return;
    }
    
    grid.innerHTML = vehicles.map(vehicle => `
        <div class="vehicle-card" onclick="showVehicleDetails(${vehicle.ID})">
            <div class="vehicle-type ${vehicle.ประเภทรถ === 'รถยนต์' ? 'car' : 'motorcycle'}">
                <i class="fas ${vehicle.ประเภทรถ === 'รถยนต์' ? 'fa-car' : 'fa-motorcycle'}"></i> ${vehicle.ประเภทรถ}
            </div>
            <h3>${vehicle.ยี่ห้อ} ${vehicle.รุ่น}</h3>
            <div class="vehicle-detail">
                <span><i class="fas fa-calendar"></i> ปี: ${vehicle.ปี}</span>
                <span><i class="fas fa-id-card"></i> ${vehicle.เลขทะเบียน}</span>
            </div>
            <div class="vehicle-detail">
                <span><i class="fas fa-road"></i> ${vehicle.ระยะไมล์?.toLocaleString()} กม.</span>
                <span><i class="fas fa-clock"></i> ${formatDate(vehicle.วันที่สร้าง)}</span>
            </div>
        </div>
    `).join('');
}

// Update maintenance list
function updateMaintenanceList() {
    const container = document.getElementById('maintenanceList');
    const filter = document.getElementById('maintenanceVehicleFilter')?.value;
    
    let filtered = [...maintenances];
    if (filter) {
        filtered = filtered.filter(m => m.Vehicle_ID == filter);
    }
    
    if (filtered.length === 0) {
        container.innerHTML = '<div class="loading">ไม่มีข้อมูลการบำรุงรักษา</div>';
        return;
    }
    
    container.innerHTML = filtered.map(maintenance => {
        const vehicle = vehicles.find(v => v.ID == maintenance.Vehicle_ID);
        return `
            <div class="maintenance-item">
                <div>
                    <strong>${vehicle ? `${vehicle.ยี่ห้อ} ${vehicle.รุ่น}` : 'ไม่ระบุรถ'}</strong>
                    <div><i class="fas fa-tools"></i> ${maintenance.รายการซ่อม}</div>
                    <small><i class="fas fa-calendar"></i> ${formatDate(maintenance.วันที่)}</small>
                    <small><i class="fas fa-road"></i> ${maintenance.ระยะไมล์?.toLocaleString()} กม.</small>
                </div>
                <div class="expense-amount">
                    <strong>${parseFloat(maintenance.ค่าใช้จ่าย).toLocaleString()} บาท</strong>
                </div>
            </div>
        `;
    }).join('');
}

// Update fuel list
function updateFuelList() {
    const container = document.getElementById('fuelList');
    const filter = document.getElementById('fuelVehicleFilter')?.value;
    
    let filtered = [...fuels];
    if (filter) {
        filtered = filtered.filter(f => f.Vehicle_ID == filter);
    }
    
    if (filtered.length === 0) {
        container.innerHTML = '<div class="loading">ไม่มีข้อมูลการเติมน้ำมัน</div>';
        return;
    }
    
    container.innerHTML = filtered.map(fuel => {
        const vehicle = vehicles.find(v => v.ID == fuel.Vehicle_ID);
        const pricePerLiter = (parseFloat(fuel.จำนวนเงิน) / parseFloat(fuel.ลิตร)).toFixed(2);
        return `
            <div class="fuel-item">
                <div>
                    <strong>${vehicle ? `${vehicle.ยี่ห้อ} ${vehicle.รุ่น}` : 'ไม่ระบุรถ'}</strong>
                    <div><i class="fas fa-gas-pump"></i> ${fuel.ลิตร} ลิตร (${pricePerLiter} บาท/ลิตร)</div>
                    <small><i class="fas fa-calendar"></i> ${formatDate(fuel.วันที่)}</small>
                    <small><i class="fas fa-road"></i> ${fuel.ระยะไมล์?.toLocaleString()} กม.</small>
                </div>
                <div class="expense-amount">
                    <strong>${parseFloat(fuel.จำนวนเงิน).toLocaleString()} บาท</strong>
                </div>
            </div>
        `;
    }).join('');
}

// Update expense list
function updateExpenseList() {
    const container = document.getElementById('expenseList');
    const allExpenses = [
        ...maintenances.map(m => ({ ...m, type: 'maintenance' })),
        ...fuels.map(f => ({ ...f, type: 'fuel' }))
    ].sort((a, b) => new Date(b.วันที่) - new Date(a.วันที่));
    
    // Update monthly and yearly summary
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    
    let monthlyTotal = 0;
    let yearlyTotal = 0;
    
    allExpenses.forEach(expense => {
        const expenseDate = new Date(expense.วันที่);
        const amount = parseFloat(expense.จำนวนเงิน || expense.ค่าใช้จ่าย) || 0;
        
        if (expenseDate.getMonth() === currentMonth && expenseDate.getFullYear() === currentYear) {
            monthlyTotal += amount;
        }
        if (expenseDate.getFullYear() === currentYear) {
            yearlyTotal += amount;
        }
    });
    
    document.getElementById('monthlyExpense').textContent = `${monthlyTotal.toLocaleString()} บาท`;
    document.getElementById('yearlyExpense').textContent = `${yearlyTotal.toLocaleString()} บาท`;
    
    if (allExpenses.length === 0) {
        container.innerHTML = '<div class="loading">ไม่มีข้อมูลค่าใช้จ่าย</div>';
        return;
    }
    
    container.innerHTML = allExpenses.slice(0, 20).map(expense => {
        const vehicle = vehicles.find(v => v.ID == expense.Vehicle_ID);
        const isMaintenance = expense.type === 'maintenance';
        return `
            <div class="expense-item">
                <div>
                    <strong>${vehicle ? `${vehicle.ยี่ห้อ} ${vehicle.รุ่น}` : 'ไม่ระบุรถ'}</strong>
                    <div><i class="fas ${isMaintenance ? 'fa-wrench' : 'fa-gas-pump'}"></i> ${isMaintenance ? expense.รายการซ่อม : 'เติมน้ำมัน'}</div>
                    <small><i class="fas fa-calendar"></i> ${formatDate(expense.วันที่)}</small>
                </div>
                <div class="expense-amount">
                    <strong>${(parseFloat(expense.จำนวนเงิน || expense.ค่าใช้จ่าย) || 0).toLocaleString()} บาท</strong>
                </div>
            </div>
        `;
    }).join('');
}

// Update filters
function updateFilters() {
    const vehicleOptions = vehicles.map(v => 
        `<option value="${v.ID}">${v.ยี่ห้อ} ${v.รุ่น} (${v.เลขทะเบียน})</option>`
    ).join('');
    
    const filters = ['maintenanceVehicleFilter', 'fuelVehicleFilter'];
    filters.forEach(filterId => {
        const select = document.getElementById(filterId);
        if (select) {
            select.innerHTML = `<option value="">ทั้งหมด</option>${vehicleOptions}`;
        }
    });
    
    // Update vehicle selects in modals
    const modalSelects = ['maintenanceVehicleId', 'fuelVehicleId'];
    modalSelects.forEach(selectId => {
        const select = document.getElementById(selectId);
        if (select) {
            select.innerHTML = `<option value="">เลือกรถ</option>${vehicleOptions}`;
        }
    });
}

// Update recent activities
function updateRecentActivities() {
    const container = document.getElementById('recentActivitiesList');
    const allActivities = [
        ...maintenances.map(m => ({ ...m, type: 'maintenance' })),
        ...fuels.map(f => ({ ...f, type: 'fuel' }))
    ].sort((a, b) => new Date(b.วันที่) - new Date(a.วันที่)).slice(0, 5);
    
    if (allActivities.length === 0) {
        container.innerHTML = '<div class="loading">ไม่มีกิจกรรมล่าสุด</div>';
        return;
    }
    
    container.innerHTML = allActivities.map(activity => {
        const vehicle = vehicles.find(v => v.ID == activity.Vehicle_ID);
        const isMaintenance = activity.type === 'maintenance';
        return `
            <div class="activity-item">
                <div>
                    <i class="fas ${isMaintenance ? 'fa-wrench' : 'fa-gas-pump'}"></i>
                    <strong>${vehicle ? `${vehicle.ยี่ห้อ} ${vehicle.รุ่น}` : 'รถ'}</strong>
                    <span>${isMaintenance ? activity.รายการซ่อม : 'เติมน้ำมัน'}</span>
                </div>
                <div>
                    <span>${(parseFloat(activity.จำนวนเงิน || activity.ค่าใช้จ่าย) || 0).toLocaleString()} บาท</span>
                    <small>${formatDate(activity.วันที่)}</small>
                </div>
            </div>
        `;
    }).join('');
}

// Update alerts
function updateAlerts() {
    vehicles.forEach(vehicle => {
        const lastMaintenance = maintenances
            .filter(m => m.Vehicle_ID == vehicle.ID)
            .sort((a, b) => new Date(b.วันที่) - new Date(a.วันที่))[0];
        
        if (lastMaintenance) {
            const lastDate = new Date(lastMaintenance.วันที่);
            const monthsDiff = (new Date() - lastDate) / (1000 * 60 * 60 * 24 * 30);
            if (monthsDiff >= settings.timeAlert) {
                showNotification(`รถ ${vehicle.ยี่ห้อ} ${vehicle.รุ่น} ถึงกำหนดบำรุงรักษา`, 'warning');
            }
        }
    });
}

// Show vehicle details
window.showVehicleDetails = (vehicleId) => {
    const vehicle = vehicles.find(v => v.ID == vehicleId);
    if (vehicle) {
        alert(`รายละเอียดรถ:
        ยี่ห้อ: ${vehicle.ยี่ห้อ}
        รุ่น: ${vehicle.รุ่น}
        ปี: ${vehicle.ปี}
        ทะเบียน: ${vehicle.เลขทะเบียน}
        ระยะทาง: ${vehicle.ระยะไมล์?.toLocaleString()} กม.`);
    }
};

// Format date
function formatDate(dateString) {
    if (!dateString) return '-';
    const date = new Date(dateString);
    return date.toLocaleDateString('th-TH');
}

// Show notification
function showNotification(message, type = 'info') {
    // Simple alert for now - can be enhanced with custom toast
    console.log(`[${type.toUpperCase()}] ${message}`);
    // Optional: use a better notification system
    if (type === 'error') {
        alert(`❌ ${message}`);
    } else if (type === 'warning') {
        alert(`⚠️ ${message}`);
    } else {
        alert(`✅ ${message}`);
    }
}

// Show/hide loading
function showLoading() {
    // Can add loading overlay
}

function hideLoading() {
    // Remove loading overlay
}

// Setup event listeners
function setupEventListeners() {
    // Sidebar navigation
    document.querySelectorAll('.nav-item').forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const page = item.dataset.page;
            showPage(page);
            
            // Close sidebar on mobile
            if (window.innerWidth <= 768) {
                document.getElementById('sidebar').classList.remove('open');
            }
        });
    });
    
    // Mobile menu toggle
    document.getElementById('mobileMenuToggle').addEventListener('click', () => {
        document.getElementById('sidebar').classList.toggle('open');
    });
    
    // Add vehicle button
    document.getElementById('addVehicleBtn')?.addEventListener('click', () => {
        document.getElementById('vehicleForm').reset();
        document.getElementById('vehicleId').value = '';
        document.getElementById('vehicleModal').style.display = 'block';
    });
    
    // Add maintenance button
    document.getElementById('addMaintenanceBtn')?.addEventListener('click', () => {
        document.getElementById('maintenanceForm').reset();
        document.getElementById('maintenanceDate').valueAsDate = new Date();
        document.getElementById('maintenanceModal').style.display = 'block';
    });
    
    // Add fuel button
    document.getElementById('addFuelBtn')?.addEventListener('click', () => {
        document.getElementById('fuelForm').reset();
        document.getElementById('fuelDate').valueAsDate = new Date();
        document.getElementById('fuelModal').style.display = 'block';
    });
    
    // Save settings button
    document.getElementById('saveSettingsBtn')?.addEventListener('click', saveSettings);
    
    // Close modals
    document.querySelectorAll('.close').forEach(closeBtn => {
        closeBtn.addEventListener('click', () => {
            closeBtn.closest('.modal').style.display = 'none';
        });
    });
    
    // Vehicle form submit
    document.getElementById('vehicleForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const vehicleData = {
            ประเภทรถ: document.getElementById('vehicleType').value,
            ยี่ห้อ: document.getElementById('vehicleBrand').value,
            รุ่น: document.getElementById('vehicleModel').value,
            ปี: parseInt(document.getElementById('vehicleYear').value),
            เลขทะเบียน: document.getElementById('vehiclePlate').value,
            ระยะไมล์: parseInt(document.getElementById('vehicleMileage').value),
            วันที่สร้าง: new Date().toISOString().split('T')[0]
        };
        
        const success = await addVehicle(vehicleData);
        if (success) {
            document.getElementById('vehicleModal').style.display = 'none';
        }
    });
    
    // Maintenance form submit
    document.getElementById('maintenanceForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const maintenanceData = {
            Vehicle_ID: parseInt(document.getElementById('maintenanceVehicleId').value),
            วันที่: document.getElementById('maintenanceDate').value,
            รายการซ่อม: document.getElementById('maintenanceType').value,
            ค่าใช้จ่าย: parseFloat(document.getElementById('maintenanceCost').value),
            ระยะไมล์: parseInt(document.getElementById('maintenanceMileage').value)
        };
        
        const success = await addMaintenance(maintenanceData);
        if (success) {
            document.getElementById('maintenanceModal').style.display = 'none';
        }
    });
    
    // Fuel form submit
    document.getElementById('fuelForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fuelData = {
            Vehicle_ID: parseInt(document.getElementById('fuelVehicleId').value),
            วันที่: document.getElementById('fuelDate').value,
            จำนวนเงิน: parseFloat(document.getElementById('fuelAmount').value),
            ลิตร: parseFloat(document.getElementById('fuelLiters').value),
            ระยะไมล์: parseInt(document.getElementById('fuelMileage').value)
        };
        
        const success = await addFuel(fuelData);
        if (success) {
            document.getElementById('fuelModal').style.display = 'none';
        }
    });
    
    // Filter change events
    document.getElementById('maintenanceVehicleFilter')?.addEventListener('change', updateMaintenanceList);
    document.getElementById('fuelVehicleFilter')?.addEventListener('change', updateFuelList);
    
    // Report tabs
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            updateReport(btn.dataset.report);
        });
    });
    
    // Click outside modal to close
    window.addEventListener('click', (e) => {
        if (e.target.classList.contains('modal')) {
            e.target.style.display = 'none';
        }
    });
}

// Show page
function showPage(page) {
    // Update active page
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.getElementById(`${page}-page`).classList.add('active');
    
    // Update active nav item
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.remove('active');
        if (item.dataset.page === page) {
            item.classList.add('active');
        }
    });
    
    // Update report if needed
    if (page === 'reports') {
        updateReport('expense');
    }
}

// Update report
function updateReport(type) {
    const container = document.getElementById('reportContent');
    if (type === 'expense') {
        // Generate expense report
        const expenseData = getExpenseReportData();
        container.innerHTML = `
            <div class="report-container">
                <h3>รายงานค่าใช้จ่ายรวม</h3>
                <table class="report-table">
                    <thead>
                        <tr><th>ประเภท</th><th>จำนวนรายการ</th><th>รวมค่าใช้จ่าย</th></tr>
                    </thead>
                    <tbody>
                        <tr><td>บำรุงรักษา</td><td>${expenseData.maintenance.count}</td><td>${expenseData.maintenance.total.toLocaleString()} บาท</td></tr>
                        <tr><td>เติมน้ำมัน</td><td>${expenseData.fuel.count}</td><td>${expenseData.fuel.total.toLocaleString()} บาท</td></tr>
                        <tr class="total-row"><td><strong>รวมทั้งหมด</strong></td><td><strong>${expenseData.total.count}</strong></td><td><strong>${expenseData.total.amount.toLocaleString()} บาท</strong></td></tr>
                    </tbody>
                </table>
            </div>
        `;
    } else {
        // Generate maintenance report
        const maintenanceData = getMaintenanceReportData();
        container.innerHTML = `
            <div class="report-container">
                <h3>รายงานการบำรุงรักษาแยกตามประเภท</h3>
                <table class="report-table">
                    <thead>
                        <tr><th>รายการซ่อม</th><th>จำนวนครั้ง</th><th>ค่าใช้จ่ายรวม</th></tr>
                    </thead>
                    <tbody>
                        ${Object.entries(maintenanceData).map(([type, data]) => `
                            <tr><td>${type}</td><td>${data.count}</td><td>${data.total.toLocaleString()} บาท</td></tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }
}

// Get expense report data
function getExpenseReportData() {
    let maintenanceTotal = 0;
    let fuelTotal = 0;
    
    maintenances.forEach(m => maintenanceTotal += parseFloat(m.ค่าใช้จ่าย) || 0);
    fuels.forEach(f => fuelTotal += parseFloat(f.จำนวนเงิน) || 0);
    
    return {
        maintenance: { count: maintenances.length, total: maintenanceTotal },
        fuel: { count: fuels.length, total: fuelTotal },
        total: { count: maintenances.length + fuels.length, amount: maintenanceTotal + fuelTotal }
    };
}

// Get maintenance report data
function getMaintenanceReportData() {
    const report = {};
    maintenances.forEach(m => {
        const type = m.รายการซ่อม;
        if (!report[type]) {
            report[type] = { count: 0, total: 0 };
        }
        report[type].count++;
        report[type].total += parseFloat(m.ค่าใช้จ่าย) || 0;
    });
    return report;
}

// Add CSS for report table
const style = document.createElement('style');
style.textContent = `
    .report-container {
        background: white;
        border-radius: 20px;
        padding: 20px;
    }
    .report-table {
        width: 100%;
        border-collapse: collapse;
        margin-top: 20px;
    }
    .report-table th,
    .report-table td {
        padding: 12px;
        text-align: left;
        border-bottom: 1px solid #e0e0e0;
    }
    .report-table th {
        background: #f5f5f5;
        font-weight: 600;
    }
    .total-row {
        background: #f5f5f5;
        font-weight: bold;
    }
    .expense-amount {
        text-align: right;
    }
`;
document.head.appendChild(style);