import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import '../styles/LibraryPage.css';
import { PORTS, buildRoute } from '../utils/routing';

const randomImages = ['/1.jpg', '/2.jpg', '/3.jpg', '/4.jpg', '/5.jpg'];
const categories = ['All', 'Cargo', 'Tanker', 'Cruise', 'Fishing', 'Container', 'Passenger', 'Research'];

const emptyShip = {
  name: '', type: '', destination: '', origin: '', grossTonnage: '',
  callSign: '', mmsi: '', imoNumber: '', flag: '', status: 'Underway', eta: '',
  originKey: '', destinationKey: '',
};

const sortedPorts = Object.entries(PORTS).sort((a, b) => a[1].name.localeCompare(b[1].name));

const LibraryPage = () => {
  const navigate = useNavigate();
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const isAdmin = user.access === 'Full';
  const [ships, setShips] = useState([]);
  const [newShip, setNewShip] = useState(emptyShip);
  const [showAddForm, setShowAddForm] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedShip, setSelectedShip] = useState(null);
  const [editingShip, setEditingShip] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [isContactOpen, setIsContactOpen] = useState(false);

  useEffect(() => {
    fetch('http://localhost:5000/ships')
      .then((res) => res.json())
      .then((data) => setShips(data));
  }, []);

  const handleAddShip = (e) => {
    e.preventDefault();
    const trajectory = buildRoute(newShip.originKey, newShip.destinationKey);
    const newShipData = {
      ...newShip,
      id: Date.now(),
      origin: PORTS[newShip.originKey]?.name || newShip.originKey,
      destination: PORTS[newShip.destinationKey]?.name || newShip.destinationKey,
      trajectory,
    };
    fetch('http://localhost:5000/ships', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newShipData),
    })
      .then((res) => res.json())
      .then((data) => {
        setShips([...ships, data]);
        setNewShip(emptyShip);
        setShowAddForm(false);
      });
  };

  const handleEditSave = (e) => {
    e.preventDefault();
    fetch(`http://localhost:5000/ships/${editingShip.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(editingShip),
    })
      .then((res) => res.json())
      .then((updated) => {
        setShips(ships.map((s) => (s.id === updated.id ? updated : s)));
        setEditingShip(null);
      });
  };

  const handleDeleteShip = (id) => {
    fetch(`http://localhost:5000/ships/${id}`, { method: 'DELETE' })
      .then(() => setShips(ships.filter((ship) => ship.id !== id)));
  };

  const handleShipClick = (ship) => {
    const randomImage = randomImages[Math.floor(Math.random() * randomImages.length)];
    setSelectedShip({ ...ship, image: randomImage });
  };

  const q = searchQuery.toLowerCase();
  const filteredShips = ships
    .filter((ship) => selectedCategory === 'All' || ship.type === selectedCategory)
    .filter((ship) =>
      !q ||
      ship.name?.toLowerCase().includes(q) ||
      ship.mmsi?.toLowerCase().includes(q) ||
      ship.imoNumber?.toLowerCase().includes(q)
    );

  return (
    <div className="library-page">
      <header className="header">
        <h1>Vessel Registry</h1>
        <button onClick={() => navigate('/dashboard')} className="btn">Back to Map</button>
      </header>

      {/* Category Tabs */}
      <div className="category-tabs">
        {categories.map((category) => (
          <button
            key={category}
            className={`category-tab ${selectedCategory === category ? 'active' : ''}`}
            onClick={() => setSelectedCategory(category)}
          >
            {category}
          </button>
        ))}
      </div>

      {/* Search + Add Ship Row */}
      <div className="search-add-row">
        <div className="lib-search-wrapper">
          <input
            className="lib-search-input"
            type="text"
            placeholder="Search by name, MMSI or IMO..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button className="lib-search-clear" onClick={() => setSearchQuery('')}>✕</button>
          )}
        </div>
        {isAdmin && (
          <button
            className={`add-ship-toggle ${showAddForm ? 'active' : ''}`}
            onClick={() => setShowAddForm(!showAddForm)}
          >
            {showAddForm ? '✕ Cancel' : '+ Add Ship'}
          </button>
        )}
      </div>

      {/* Collapsible Add Ship Form */}
      {isAdmin && showAddForm && (
        <form className="add-ship-form" onSubmit={handleAddShip}>
          <input placeholder="Name" value={newShip.name} onChange={(e) => setNewShip({ ...newShip, name: e.target.value })} required />
          <input placeholder="Type" value={newShip.type} onChange={(e) => setNewShip({ ...newShip, type: e.target.value })} required />
          <input placeholder="Flag" value={newShip.flag} onChange={(e) => setNewShip({ ...newShip, flag: e.target.value })} required />
          <input placeholder="Status" value={newShip.status} onChange={(e) => setNewShip({ ...newShip, status: e.target.value })} required />
          <input placeholder="MMSI (9 digits)" value={newShip.mmsi} onChange={(e) => setNewShip({ ...newShip, mmsi: e.target.value })} required />
          <input placeholder="IMO Number" value={newShip.imoNumber} onChange={(e) => setNewShip({ ...newShip, imoNumber: e.target.value })} required />
          <input placeholder="Call Sign" value={newShip.callSign} onChange={(e) => setNewShip({ ...newShip, callSign: e.target.value })} required />
          <select
            value={newShip.originKey}
            onChange={(e) => setNewShip({ ...newShip, originKey: e.target.value, origin: PORTS[e.target.value]?.name || '' })}
            required
          >
            <option value="">Origin Port</option>
            {sortedPorts.map(([key, port]) => (
              <option key={key} value={key}>{port.name}</option>
            ))}
          </select>
          <select
            value={newShip.destinationKey}
            onChange={(e) => setNewShip({ ...newShip, destinationKey: e.target.value, destination: PORTS[e.target.value]?.name || '' })}
            required
          >
            <option value="">Destination Port</option>
            {sortedPorts.map(([key, port]) => (
              <option key={key} value={key}>{port.name}</option>
            ))}
          </select>
          <input placeholder="ETA (e.g. 14 May 2026)" value={newShip.eta} onChange={(e) => setNewShip({ ...newShip, eta: e.target.value })} required />
          <input placeholder="Gross Tonnage" value={newShip.grossTonnage} onChange={(e) => setNewShip({ ...newShip, grossTonnage: e.target.value })} required />
          <button type="submit">Add Ship</button>
        </form>
      )}

      {/* Ship List */}
      <div className="ship-list">
        {filteredShips.map((ship) => (
          <div key={ship.id} className="ship-card" onClick={() => handleShipClick(ship)}>
            <h2>{ship.name}</h2>
            <p>Type: {ship.type}</p>
            {isAdmin && (
              <div className="card-actions">
                <button className="edit-button" onClick={(e) => { e.stopPropagation(); setEditingShip({ ...ship }); }}>Edit</button>
                <button className="delete-button" onClick={(e) => { e.stopPropagation(); handleDeleteShip(ship.id); }}>Delete</button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Ship Detail Popup */}
      {selectedShip && (
        <div className="popup">
          <div className="popup-content">
            <button className="popup-close" onClick={() => setSelectedShip(null)}>✖</button>
            <h2>{selectedShip.name}</h2>
            <img src={selectedShip.image} alt={selectedShip.name} className="popup-image" />
            <p><strong>Type:</strong> {selectedShip.type}</p>
            <p><strong>Flag:</strong> {selectedShip.flag}</p>
            <p><strong>Status:</strong> {selectedShip.status}</p>
            <p><strong>MMSI:</strong> {selectedShip.mmsi}</p>
            <p><strong>IMO:</strong> {selectedShip.imoNumber}</p>
            <p><strong>Call Sign:</strong> {selectedShip.callSign}</p>
            <p><strong>Origin:</strong> {selectedShip.origin}</p>
            <p><strong>Destination:</strong> {selectedShip.destination}</p>
            <p><strong>ETA:</strong> {selectedShip.eta}</p>
            <p><strong>Gross Tonnage:</strong> {selectedShip.grossTonnage} t</p>
          </div>
        </div>
      )}

      {/* Edit Ship Modal */}
      {editingShip && (
        <div className="popup">
          <div className="popup-content edit-modal">
            <button className="popup-close" onClick={() => setEditingShip(null)}>✖</button>
            <h2>Edit Ship</h2>
            <form className="edit-form" onSubmit={handleEditSave}>
              <label>Name<input value={editingShip.name} onChange={(e) => setEditingShip({ ...editingShip, name: e.target.value })} required /></label>
              <label>Type<input value={editingShip.type} onChange={(e) => setEditingShip({ ...editingShip, type: e.target.value })} /></label>
              <label>Flag<input value={editingShip.flag || ''} onChange={(e) => setEditingShip({ ...editingShip, flag: e.target.value })} /></label>
              <label>Status<input value={editingShip.status || ''} onChange={(e) => setEditingShip({ ...editingShip, status: e.target.value })} /></label>
              <label>MMSI<input value={editingShip.mmsi || ''} onChange={(e) => setEditingShip({ ...editingShip, mmsi: e.target.value })} /></label>
              <label>IMO Number<input value={editingShip.imoNumber || ''} onChange={(e) => setEditingShip({ ...editingShip, imoNumber: e.target.value })} /></label>
              <label>Call Sign<input value={editingShip.callSign || ''} onChange={(e) => setEditingShip({ ...editingShip, callSign: e.target.value })} /></label>
              <label>Origin<input value={editingShip.origin || ''} onChange={(e) => setEditingShip({ ...editingShip, origin: e.target.value })} /></label>
              <label>Destination<input value={editingShip.destination || ''} onChange={(e) => setEditingShip({ ...editingShip, destination: e.target.value })} /></label>
              <label>ETA<input value={editingShip.eta || ''} onChange={(e) => setEditingShip({ ...editingShip, eta: e.target.value })} /></label>
              <label>Gross Tonnage<input value={editingShip.grossTonnage || ''} onChange={(e) => setEditingShip({ ...editingShip, grossTonnage: e.target.value })} /></label>
              <div className="edit-form-actions">
                <button type="submit" className="save-button">Save</button>
                <button type="button" className="cancel-button" onClick={() => setEditingShip(null)}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Contact Us */}
      <div className="contact-bookmark" onClick={() => setIsContactOpen(!isContactOpen)}>
        <div className="bookmark-label">Contact Us</div>
      </div>
      {isContactOpen && (
        <>
          <div className="contact-popup-overlay" onClick={() => setIsContactOpen(false)} />
          <div className="contact-popup">
            <h3>Contact Us</h3>
            <p>Email: support@marineaware.com</p>
            <p>Phone: +1 234 567 890</p>
            <p>Address: 123 Ocean Drive, Port City</p>
          </div>
        </>
      )}
    </div>
  );
};

export default LibraryPage;
