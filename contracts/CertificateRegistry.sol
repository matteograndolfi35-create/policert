// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title Registro di certificati di PoliCert
/// @notice Sulla chain restano solo l'hash, l'emittente, la data di emissione e lo stato.
///         Documento, dati personali, salt e motivo di una revoca restano fuori dalla chain.
contract CertificateRegistry {
    enum Status {
        Valid,
        Revoked
    }

    /// @dev Nessun dato personale. Una sola riga di storage (20 + 8 + 1 byte).
    struct Certificate {
        address issuer;
        uint64 issuedAt;
        Status status;
    }

    address public admin;
    mapping(address => bool) private issuers;
    mapping(bytes32 => Certificate) private certificates;

    event IssuerAdded(address indexed issuer);
    event IssuerRemoved(address indexed issuer);
    event CertificateIssued(bytes32 indexed hash, address indexed issuer);
    event CertificateRevoked(bytes32 indexed hash, address indexed issuer);

    modifier onlyAdmin() {
        require(msg.sender == admin, "Solo admin");
        _;
    }

    modifier onlyIssuer() {
        require(issuers[msg.sender], "Emittente non accreditato");
        _;
    }

    constructor() {
        admin = msg.sender;
    }

    /// @notice Accredita un emittente (solo amministratore).
    function addIssuer(address a) external onlyAdmin {
        require(a != address(0), "Indirizzo non valido");
        require(!issuers[a], "Gia accreditato");
        issuers[a] = true;
        emit IssuerAdded(a);
    }

    /// @notice Rimuove un emittente dal registro (solo amministratore).
    function removeIssuer(address a) external onlyAdmin {
        require(issuers[a], "Non accreditato");
        issuers[a] = false;
        emit IssuerRemoved(a);
    }

    /// @notice Consultabile da chiunque, senza account.
    function isIssuer(address a) external view returns (bool) {
        return issuers[a];
    }

    /// @notice Registra l'hash di un certificato. Solo emittenti accreditati.
    function issue(bytes32 h) external onlyIssuer {
        require(certificates[h].issuer == address(0), "Gia emesso");
        certificates[h] = Certificate(msg.sender, uint64(block.timestamp), Status.Valid);
        emit CertificateIssued(h, msg.sender);
    }

    /// @notice Revoca un certificato. Cambia solo lo stato: l'hash resta invariato.
    ///         Il motivo della revoca non viene mai scritto sulla chain.
    function revoke(bytes32 h) external onlyIssuer {
        Certificate storage c = certificates[h];
        require(c.issuer == msg.sender, "Non emesso da te");
        require(c.status == Status.Valid, "Gia revocato");
        c.status = Status.Revoked;
        emit CertificateRevoked(h, msg.sender);
    }

    /// @notice Legge un certificato. Se l'hash non e registrato, issuer vale address(0).
    function verify(bytes32 h) external view returns (Certificate memory) {
        return certificates[h];
    }
}
